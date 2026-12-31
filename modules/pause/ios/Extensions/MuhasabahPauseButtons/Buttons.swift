import ManagedSettings

/** A button on Apple's page was pressed. The rules say what happens; the phone is made to match before Apple is answered. */
final class Buttons: ShieldActionDelegate {
  override func handle(action: ShieldAction, for application: ApplicationToken, completionHandler: @escaping (ShieldActionResponse) -> Void) { answer(action, PauseShields.key(application), completionHandler) }
  override func handle(action: ShieldAction, for webDomain: WebDomainToken, completionHandler: @escaping (ShieldActionResponse) -> Void) { answer(action, PauseShields.key(webDomain), completionHandler) }
  override func handle(action: ShieldAction, for category: ActivityCategoryToken, completionHandler: @escaping (ShieldActionResponse) -> Void) { answer(action, PauseShields.key(category), completionHandler) }

  private func answer(_ action: ShieldAction, _ key: String, _ done: @escaping (ShieldActionResponse) -> Void) {
    guard let press = press(action) else { return done(.close) }
    switch PauseShields.settle({ $0.press(press, on: key) }) {
    case .open: done(.none)
    case .openUs:
      if #available(iOS 26.5, *) { done(.openParentalControlsApp) } else { done(.close) }
    case .drawAgain: done(.defer)
    case .close, nil: done(.close)
    }
  }

  private func press(_ action: ShieldAction) -> PausePress? {
    if #available(iOS 26.4, *) {
      switch action {
      case .firstSecondarySubmenuItemPressed: return .choice(0)
      case .secondSecondarySubmenuItemPressed: return .choice(1)
      case .thirdSecondarySubmenuItemPressed: return .choice(2)
      default: break
      }
    }
    switch action {
    case .primaryButtonPressed: return .primary
    case .secondaryButtonPressed: return .secondary
    default: return nil
    }
  }
}
