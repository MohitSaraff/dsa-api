import { spawnSync } from 'node:child_process';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pythonHarness = String.raw`
import ast, inspect, io, json, sys, traceback

payload = json.load(sys.stdin)
blocked_imports = {"os", "subprocess", "socket", "pathlib", "shutil", "importlib", "urllib", "requests"}
blocked_names = {"open", "eval", "exec", "compile", "__import__"}
blocked_attributes = {"system", "popen", "spawn", "fork", "remove", "unlink", "rmtree",
                      "write_text", "write_bytes", "connect", "urlopen", "modules"}

def check_source(source):
    tree = ast.parse(source)
    for node in ast.walk(tree):
        if isinstance(node, (ast.Import, ast.ImportFrom)):
            names = [item.name.split(".")[0] for item in node.names] if isinstance(node, ast.Import) else [node.module.split(".")[0]]
            if any(name in blocked_imports for name in names):
                raise RuntimeError("reference uses a disallowed system or network module")
        if isinstance(node, ast.Name) and node.id in blocked_names:
            raise RuntimeError("reference uses a disallowed dynamic execution or file API")
        if isinstance(node, ast.Attribute) and node.attr in blocked_attributes:
            raise RuntimeError("reference uses a disallowed system, network, or filesystem API")

def equivalent(actual, expected):
    a, e = actual.strip(), str(expected).strip()
    if a == e:
        return True
    try:
        return json.loads(a) == json.loads(e)
    except Exception:
        return False

def invoke_starter(source, data):
    namespace = {"__name__": "starter"}
    exec(compile("from __future__ import annotations\n" + source, "<starter>", "exec"), namespace)
    cls = namespace.get("Solution")
    if cls is None:
        raise RuntimeError("starter does not define Solution")
    instance = cls()
    method = getattr(instance, "solve", None)
    if not callable(method):
        raise RuntimeError("starter does not define solve")
    signature = inspect.signature(method)
    params = [p for p in signature.parameters.values()
              if p.kind in (p.POSITIONAL_ONLY, p.POSITIONAL_OR_KEYWORD)]
    values = []
    for index, param in enumerate(params):
        if param.name in data:
            values.append(data[param.name])
        elif index < len(data):
            values.append(list(data.values())[index])
        elif param.default is inspect.Parameter.empty:
            raise RuntimeError("no test input matches solve parameter " + param.name)
    return method(*values)

def run_case(source, case, starter=False):
    data = json.loads(case["stdin"])
    out = io.StringIO()
    err = io.StringIO()
    old_in, old_out, old_err = sys.stdin, sys.stdout, sys.stderr
    try:
        sys.stdin = io.StringIO(json.dumps(data, separators=(",", ":")) + "\n")
        sys.stdout, sys.stderr = out, err
        if starter:
            check_source(source)
            result = invoke_starter(source, data)
            actual = json.dumps(result, separators=(",", ":"), sort_keys=True)
        else:
            check_source(source)
            namespace = {"__name__": "__main__", "List": list, "Dict": dict, "Set": set, "Tuple": tuple}
            exec(compile("from __future__ import annotations\n" + source, "<reference>", "exec"), namespace)
            actual = out.getvalue().strip()
            if not actual and "Solution" in namespace:
                cls = namespace["Solution"]
                method = getattr(cls(), "solve", None)
                if callable(method):
                    result = invoke_starter(source, data)
                    actual = json.dumps(result, separators=(",", ":"), sort_keys=True)
                else:
                    candidates = [name for name, value in vars(cls).items()
                                  if not name.startswith("_") and callable(value)]
                    if len(candidates) != 1:
                        raise RuntimeError("cannot identify the reference method")
                    method = getattr(cls(), candidates[0])
                    signature = inspect.signature(method)
                    args = [data[p.name] for p in signature.parameters.values()
                            if p.name in data]
                    result = method(*args)
                    actual = json.dumps(result, separators=(",", ":"), sort_keys=True)
        return actual, None
    except Exception:
        return "", traceback.format_exc(limit=2)
    finally:
        sys.stdin, sys.stdout, sys.stderr = old_in, old_out, old_err

failures = []
reference = payload.get("reference", "")
try:
    check_source(reference)
except Exception:
    failures.append({"reason": "reference rejected before execution: " + traceback.format_exc(limit=1).strip()})
else:
    for index, case in enumerate(payload["tests"]):
        actual, error = run_case(reference, case)
        if error or not equivalent(actual, case["expectedStdout"]):
            failures.append({"case": index, "order": case.get("order"), "expected": case["expectedStdout"],
                             "actual": actual, "error": error})

starter_passes = []
starter = payload.get("starter", "")
if starter:
    try:
        check_source(starter)
    except Exception:
        pass
    else:
        for index, case in enumerate(payload["tests"]):
            actual, error = run_case(starter, case, starter=True)
            if not error and equivalent(actual, case["expectedStdout"]):
                starter_passes.append(index)

json.dump({"failures": failures, "starterPasses": starter_passes}, sys.stdout)
`;

function runPython(candidate) {
  const result = spawnSync('python3', ['-c', pythonHarness], {
    input: JSON.stringify({
      reference: candidate.sourceCode,
      starter: candidate.detail.starterCodes.python,
      tests: candidate.tests
    }),
    encoding: 'utf8',
    timeout: 15_000,
    maxBuffer: 8 * 1024 * 1024
  });
  if (result.error) return { failures: [{ reason: `python3 execution failed: ${result.error.message}` }], starterPasses: [] };
  if (result.status !== 0) {
    return {
      failures: [{ reason: `Python verifier exited with ${result.status}: ${(result.stderr || result.stdout).trim().slice(0, 1000)}` }],
      starterPasses: []
    };
  }
  try {
    return JSON.parse(result.stdout);
  } catch {
    return { failures: [{ reason: `Python verifier returned invalid JSON: ${result.stdout.slice(0, 1000)}` }], starterPasses: [] };
  }
}

export async function verifyDataset(candidates, { rootDir = root, writeReport = true } = {}) {
  const verified = [];
  const quarantined = [];
  const rejectedTestCases = [];
  for (const candidate of candidates) {
    const { detail, tests, sourceCode, rejectedTests = [] } = candidate;
    const failures = [];
    if (rejectedTests.length) {
      rejectedTestCases.push({ id: detail.id, slug: detail.slug, reasons: rejectedTests });
    }
    if (!tests.length) failures.push('no valid example or hidden test cases remain');
    if (!sourceCode?.trim()) failures.push('no Python reference solution is available');

    let verifiedSource = sourceCode;
    if (tests.length && sourceCode?.trim()) {
      let result = runPython(candidate);
      if (result.failures.length && candidate.alternateSourceCode?.trim()) {
        const alternate = runPython({ ...candidate, sourceCode: candidate.alternateSourceCode });
        if (!alternate.failures.length) {
          result = alternate;
          verifiedSource = candidate.alternateSourceCode;
        }
      }
      for (const failure of result.failures) {
        failures.push(failure.reason ?? `case ${failure.case} (order ${failure.order}) failed: ${failure.error ?? `expected ${JSON.stringify(failure.expected)}, received ${JSON.stringify(failure.actual)}`}`);
      }
      if (result.starterPasses.length === tests.length) {
        failures.push(`starter code unexpectedly passes all ${tests.length} test cases`);
      }
    }

    if (failures.length) {
      quarantined.push({
        id: detail.id,
        slug: detail.slug,
        title: detail.title,
        reasons: failures
      });
      continue;
    }
    detail.hasPythonJudge = true;
    const pythonSolution = detail.solutions.find(solution => solution.language === 'python');
    if (pythonSolution) pythonSolution.code = verifiedSource;
    else detail.solutions.unshift({
      approach: 'Reference solution',
      language: 'python',
      code: verifiedSource,
      timeComplexity: null,
      spaceComplexity: null,
      explanationMd: ''
    });
    verified.push(detail);
  }

  if (writeReport) {
    const reportsDir = path.join(rootDir, 'reports');
    await mkdir(reportsDir, { recursive: true });
    await writeFile(path.join(reportsDir, 'quarantined.json'), `${JSON.stringify({
      quarantinedProblems: quarantined,
      rejectedTestCases
    }, null, 2)}\n`);
  }
  return { verified, quarantined, rejectedTestCases };
}

async function verifyGeneratedFiles() {
  const problemsDir = path.join(root, 'public/data/problems');
  let names;
  try {
    names = (await readdir(problemsDir)).filter(name => name.endsWith('.json'));
  } catch (error) {
    if (error.code === 'ENOENT') throw new Error('No built problem files found. Run npm run build:data first.');
    throw error;
  }
  const candidates = [];
  for (const name of names) {
    const detail = JSON.parse(await readFile(path.join(problemsDir, name), 'utf8'));
    const tests = [...detail.exampleTestCases, ...detail.hiddenTestCases];
    candidates.push({
      detail,
      tests,
      sourceCode: detail.solutions.find(solution => solution.language === 'python')?.code ?? ''
    });
  }
  const { verified, quarantined, rejectedTestCases } = await verifyDataset(candidates, { writeReport: false });
  const reportPath = path.join(root, 'reports/quarantined.json');
  let priorReport = { quarantinedProblems: [], rejectedTestCases: [] };
  try {
    priorReport = JSON.parse(await readFile(reportPath, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const existingSlugs = new Set(priorReport.quarantinedProblems.map(item => item.slug));
  const combinedProblems = [
    ...priorReport.quarantinedProblems,
    ...quarantined.filter(item => !existingSlugs.has(item.slug))
  ];
  await writeFile(reportPath, `${JSON.stringify({
    quarantinedProblems: combinedProblems,
    rejectedTestCases: priorReport.rejectedTestCases.length
      ? priorReport.rejectedTestCases : rejectedTestCases
  }, null, 2)}\n`);
  const verifiedSlugs = new Set(verified.map(problem => problem.slug));
  for (const name of names) {
    const slug = name.slice(0, -5);
    if (verifiedSlugs.has(slug)) {
      const problem = verified.find(item => item.slug === slug);
      await writeFile(path.join(problemsDir, name), `${JSON.stringify(problem, null, 2)}\n`);
    }
  }
  console.log(`Verified ${verified.length} Python judges; quarantined ${quarantined.length} problems.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await verifyGeneratedFiles();
}
