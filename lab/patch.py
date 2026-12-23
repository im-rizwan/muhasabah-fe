"""The preview build's fake server, in every process (the one an answer starts too), on the device's own clock, saying what it is sent."""
from pathlib import Path
def sub(p, a, b):
    s = Path(p).read_text(); assert a in s, (p, a); Path(p).write_text(s.replace(a, b, 1))
sub('index.ts', "import { answerFirst }", "import '@/web-demo/install';\nimport { answerFirst }")
sub('index.ts', "    require('expo-router/entry');\n    return", "    (require('./modules/reminders') as typeof import('./modules/reminders')).native?.mark?.('screens');\n    require('expo-router/entry');\n    return")
sub('src/web-demo/demo-core.ts', '  pinClock(state);\n', '  void pinClock;\n')
sub('src/web-demo/world.ts', "    if (data === null && method === 'DELETE')", "    if (method !== 'GET') {\n      const line = `${method} ${url} ${JSON.stringify(body)}`;\n      if (Platform.OS === 'ios') native?.mark?.(`server got: ${line}`);\n      else console.log(`[lab] ${line}`);\n    }\n    if (data === null && method === 'DELETE')")
sub('src/web-demo/world.ts', '/**', "import { Platform } from 'react-native';\nimport { native } from '../../modules/reminders';\n/**")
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
sub(S, "  await within(outbox.flush(), SEND_FOR_MS);", "  await within(outbox.flush(), SEND_FOR_MS);\n  native?.mark?.('send: flushed');")
sub(S, "import { takeAnswers } from './answers';", "import { native } from '../../../modules/reminders';\nimport { takeAnswers } from './answers';")
