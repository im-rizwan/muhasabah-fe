"""The preview build's fake server, in every process (the one an answer starts too), on the device's own clock, saying what it is sent."""
from pathlib import Path
def sub(p, a, b):
    s = Path(p).read_text(); assert a in s, (p, a); Path(p).write_text(s.replace(a, b, 1))
sub('index.ts', "  require('@/features/reminders/background');", "  require('@/web-demo/install');\n  require('@/features/reminders/background');")
sub('src/web-demo/demo-core.ts', '  pinClock(state);\n', '  void pinClock;\n')
sub('src/web-demo/world.ts', '  private answered: AxiosAdapter = (config) =>\n    localAdapter(', """  private answered: AxiosAdapter = (config) => {
    if (config.method !== 'get') {
      const line = `${(config.method ?? '').toUpperCase()} ${config.url} ${typeof config.data === 'string' ? config.data : JSON.stringify(config.data)}`;
      if (Platform.OS === 'ios') Settings.set({ lab: `${Settings.get('lab') ?? ''}${line}\\n` });
      else console.log(`[lab] ${line}`);
    }
    return localAdapter(""")
sub('src/web-demo/world.ts', '    })(config);\n', '    })(config);\n  };\n')
sub('src/web-demo/world.ts', '/**', "import { Platform, Settings } from 'react-native';\n/**")
# Where the time goes after an answer: marks from Swift and from JS, and a heartbeat of the main thread
M = 'modules/reminders/ios/'
sub(M + 'ReminderStore.swift', 'typealias JSON = [String: Any]', '''typealias JSON = [String: Any]

func labMark(_ what: String) {
  let line = "\\(Date().timeIntervalSince1970) \\(what)\\n"
  if let h = FileHandle(forWritingAtPath: "/tmp/lab/shots/marks.txt") { h.seekToEndOfFile(); h.write(Data(line.utf8)); try? h.close() }
}
func labBeat(_ n: Int = 0) {
  guard n < 45 else { return }
  labMark("main thread \\(n), state \\(UIApplication.shared.applicationState.rawValue)")
  DispatchQueue.main.asyncAfter(deadline: .now() + 1) { labBeat(n + 1) }
}''')
sub(M + 'ReminderStore.swift', 'import Foundation\n', 'import Foundation\nimport UIKit\n')
sub(M + 'RemindersCenter.swift', '    Reminders.launched()\n', '    labMark("launched, state \\(application.applicationState.rawValue)"); labBeat()\n    Reminders.launched()\n    labMark("launched done")\n')
sub(M + 'RemindersCenter.swift', '      stayAwake()\n', '      labMark("answer pressed"); stayAwake()\n')
sub(M + 'RemindersCenter.swift', '        self?.onAnswer?()\n', '        labMark("answer done, listening: \\(self?.onAnswer != nil)"); self?.onAnswer?()\n')
sub(M + 'RemindersModule.swift', '    Function("finished") {\n', '    Function("mark") { (what: String) in labMark("js " + what) }\n    Function("finished") {\n      labMark("js finished")\n')
sub(M + 'RemindersModule.swift', '    OnCreate {\n', '    OnCreate {\n      labMark("module made")\n')
sub('modules/reminders/index.ts', '  finished?(): void;', '  finished?(): void;\n  mark?(what: string): void;')
B = 'src/features/reminders/background.ts'
sub(B, "import { native } from '../../../modules/reminders';", "import { native } from '../../../modules/reminders';\nnative?.mark?.(`background.ts, state ${AppState.currentState}`);\nsetTimeout(() => native?.mark?.('timer 0'), 0);\nsetTimeout(() => native?.mark?.('timer 100'), 100);\nvoid Promise.resolve().then(() => native?.mark?.('microtask'));")
S = 'src/features/reminders/send.ts'
sub(S, "  const { status, user } = await session();", "  native?.mark?.('send: session');\n  const { status, user } = await session();\n  native?.mark?.(`send: ${status}`);")
sub(S, "  await takeAnswers(user.id);", "  await takeAnswers(user.id);\n  native?.mark?.('send: taken');")
W = "  await within(outbox.flush().then(() => keep.send()), SEND_FOR_MS);"
sub(S, W, W + "\n  native?.mark?.('send: flushed');")
sub(S, "import { takeAnswers } from './answers';", "import { native } from '../../../modules/reminders';\nimport { takeAnswers } from './answers';")

# The files are locked now, so the lab keeps a readable copy of its own to look at. Only here, never in the app
K = 'modules/reminders/android/src/main/java/com/muhasabah/reminders/ReminderStore.kt'
sub(K, '  private val prefs = context', '  private val lab = context.getSharedPreferences("lab.copy", Context.MODE_PRIVATE)\n  private val prefs = context')
sub(K, '  private fun write(name: String, value: JSONObject?) {\n', '  private fun write(name: String, value: JSONObject?) {\n    lab.edit().putString(name, value?.toString()).commit()\n')
sub(M + 'ReminderStore.swift', '    unsaved[name] = nil\n    let url', """    unsaved[name] = nil
    let copies = folder.deletingLastPathComponent().appendingPathComponent("lab", isDirectory: true)
    try? FileManager.default.createDirectory(at: copies, withIntermediateDirectories: true)
    try? JSONSerialization.data(withJSONObject: value ?? [:]).write(to: copies.appendingPathComponent("\\(name).json"), options: .atomic)
    let url""")
sub(M + 'ReminderStore.swift', "couldn't lock \\(name)\")", "couldn't lock \\(name)\"); labMark(\"not locked: \\(name)\")")
sub(M + 'ReminderLock.swift', '    return added == errSecSuccess ? made : nil', '    labMark("key made: \\(added)")\n    return added == errSecSuccess ? made : nil')

# The app as it really keeps things (src/lab/kept.ts): what an answer does with the app closed goes through the locked ledger
sub('src/web-demo/demo-native.ts', "  applyDemo(stateFrom(", "  // eslint-disable-next-line @typescript-eslint/no-require-imports\n  if (!(require('@/lab/kept') as typeof import('@/lab/kept')).installKept()) applyDemo(stateFrom(")
sub('src/ledger/here.ts', "setKeeper((asked) => keep.ask(asked));", """setKeeper(async (asked) => {
  const answer = await keep.ask(asked);
  if (asked.method !== 'GET') (require('@/lab/kept') as typeof import('@/lab/kept')).labSay(`kept ${asked.method} ${asked.path} ${answer.status} ${JSON.stringify(asked.body)}`);
  return answer;
});""")
