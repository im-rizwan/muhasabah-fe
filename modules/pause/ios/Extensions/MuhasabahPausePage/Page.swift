import ManagedSettings
import ManagedSettingsUI
import UIKit

/** What Apple's page says before a chosen app. It only reads: a page can be drawn more than once. */
final class Page: ShieldConfigurationDataSource {
  override func configuration(shielding application: Application) -> ShieldConfiguration { page(application.token.map { [PauseShields.key($0)] } ?? [], application.localizedDisplayName) }
  override func configuration(shielding application: Application, in category: ActivityCategory) -> ShieldConfiguration {
    page([application.token.map { PauseShields.key($0) }, category.token.map { PauseShields.key($0) }].compactMap { $0 }, application.localizedDisplayName ?? category.localizedDisplayName)
  }
  override func configuration(shielding webDomain: WebDomain) -> ShieldConfiguration { page(webDomain.token.map { [PauseShields.key($0)] } ?? [], webDomain.domain) }
  override func configuration(shielding webDomain: WebDomain, in category: ActivityCategory) -> ShieldConfiguration {
    page([webDomain.token.map { PauseShields.key($0) }, category.token.map { PauseShields.key($0) }].compactMap { $0 }, webDomain.domain ?? category.localizedDisplayName)
  }

  private func page(_ keys: [String], _ name: String?) -> ShieldConfiguration {
    // Apple's own page, should the plan not be readable: the app stays closed until Muhasabah is opened
    guard let rules = PauseShields.rules(), let own = keys.first else { return ShieldConfiguration() }
    // An app can stand here for itself or for its group: the one with a rule is the one whose buttons are answered
    let key = keys.first(where: rules.isOver) ?? keys.first(where: rules.plan.apps.contains) ?? own
    let shown = rules.page(for: key, name: name)
    let color = { (role: String) in UIColor { traits in UIColor(hex: rules.plan.colors[traits.userInterfaceStyle == .dark ? "dark" : "light"]?[role]) } }
    let label = { (text: String, role: String) in ShieldConfiguration.Label(text: text, color: color(role)) }
    let icon = UIImage(named: "PauseMark")
    if #available(iOS 26.4, *), !shown.choices.isEmpty {
      return ShieldConfiguration(backgroundBlurStyle: nil, backgroundColor: color("canvas"), icon: icon, title: label(shown.title, "ink"), subtitle: label(shown.body, "inkMuted"), primaryButtonLabel: label(shown.primary, "onAccent"), primaryButtonBackgroundColor: color("accent"), secondaryButtonLabel: label(shown.secondary, "accent"), secondaryButtonSubmenuItems: shown.choices)
    }
    return ShieldConfiguration(backgroundBlurStyle: nil, backgroundColor: color("canvas"), icon: icon, title: label(shown.title, "ink"), subtitle: label(shown.body, "inkMuted"), primaryButtonLabel: label(shown.primary, "onAccent"), primaryButtonBackgroundColor: color("accent"), secondaryButtonLabel: label(shown.secondary, "accent"))
  }
}

private extension UIColor {
  /** "#2c5d5b" */
  convenience init(hex: String?) {
    let n = Int(hex?.dropFirst() ?? "", radix: 16) ?? 0x808080
    self.init(red: CGFloat(n >> 16 & 255) / 255, green: CGFloat(n >> 8 & 255) / 255, blue: CGFloat(n & 255) / 255, alpha: 1)
  }
}
