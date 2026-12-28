import AppIntents
internal import MuhasabahPause

// Our action in Apple's Shortcuts app: "Pause before an app". It is copied into the app itself by
// plugins/with-pause-iphone.js, because iOS finds actions only there. It needs no permission from Apple:
// the person makes the automation, "when Instagram is opened", and can take it away again.

/** The same names as in PauseByShortcut.addresses. */
enum PausedApp: String, AppEnum {
  case instagram, facebook, x, tiktok, youtube, snapchat, reddit, threads, pinterest, netflix, other

  static let typeDisplayRepresentation: TypeDisplayRepresentation = "App"
  static let caseDisplayRepresentations: [PausedApp: DisplayRepresentation] = [
    .instagram: "Instagram",
    .facebook: "Facebook",
    .x: "X",
    .tiktok: "TikTok",
    .youtube: "YouTube",
    .snapchat: "Snapchat",
    .reddit: "Reddit",
    .threads: "Threads",
    .pinterest: "Pinterest",
    .netflix: "Netflix",
    .other: "Another app",
  ]
}

@available(iOS 26.0, *)
struct PauseBeforeAppIntent: AppIntent {
  static let title: LocalizedStringResource = "Pause before an app"
  static let description = IntentDescription("A short pause in Muhasabah before the app you just opened. Then you choose whether to go on. Use it in an automation for when that app is opened.")
  /** Looks first, and comes to the front only when there is a pause. */
  static let supportedModes: IntentModes = [.background, .foreground(.dynamic)]
  static let authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication

  @Parameter(title: "App", description: "The app that this automation is for")
  var app: PausedApp

  static var parameterSummary: some ParameterSummary { Summary("Pause before \(\.$app)") }

  @MainActor
  func perform() async throws -> some IntentResult {
    guard PauseByShortcut.comes(before: app.rawValue) else { return .result() }
    do {
      try await continueInForeground(alwaysConfirm: false)
    } catch {
      // Whatever goes wrong, the app they opened stays open
      PauseByShortcut.givenUp()
      return .result()
    }
    PauseByShortcut.show(before: app.rawValue)
    return .result()
  }
}
