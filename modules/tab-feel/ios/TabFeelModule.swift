import ExpoModulesCore
import UIKit
import UIKit.UIGestureRecognizerSubclass

/** What JavaScript asks about the last finger on the bar. It's written on the main thread and read on another. */
final class LastFinger {
  static let shared = LastFinger()
  /** A press on a tab is told to JavaScript at once. Later than this it is another one, such as VoiceOver's, which has no finger. */
  private static let stillTheSame: TimeInterval = 1
  private let lock = NSLock()
  private var at: Date?

  func lifted(glided: Bool) {
    lock.lock()
    defer { lock.unlock() }
    at = glided ? Date() : nil
  }
  var glided: Bool {
    lock.lock()
    defer { lock.unlock() }
    return at.map { Date().timeIntervalSince($0) < Self.stillTheSame } ?? false
  }
}

/**
 * Watches the finger on Apple's tab bar and never takes it: the bar moves its glass and opens the tab by itself, as
 * ever. For each tab the finger gets to there is the lightest tick, which follows the iPhone's own haptics setting.
 */
final class TabWatcher: UIGestureRecognizer, UIGestureRecognizerDelegate {
  /** The same as in src/components/glide/glide.ts: from here a finger glides, and so far off the bar it is off. */
  private static let glidesFrom: CGFloat = 7
  private static let over: CGFloat = 56
  /** Further than this from the nearest name is no tab: Quick stands apart, and its circle has no name written on it. */
  private static let beside: CGFloat = 48
  /** A finger that lifts further than this from where it came down has not tapped, whatever it lifts from. */
  private static let taps: CGFloat = 40
  private let tick = UISelectionFeedbackGenerator()
  private var began = CGPoint.zero
  private var on: Int?
  private var gliding = false
  private var passed = false

  init() {
    super.init(target: nil, action: nil)
    cancelsTouchesInView = false
    delaysTouchesBegan = false
    delaysTouchesEnded = false
    delegate = self
  }

  func gestureRecognizer(_ gestureRecognizer: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer) -> Bool { true }
  override func canPrevent(_ other: UIGestureRecognizer) -> Bool { false }
  override func canBePrevented(by other: UIGestureRecognizer) -> Bool { false }

  override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent) {
    guard numberOfTouches == touches.count, let touch = touches.first else { return }
    began = touch.location(in: view)
    on = tab(at: began)
    gliding = false
    passed = false
    LastFinger.shared.lifted(glided: false)
    tick.prepare()
  }

  override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent) {
    guard let point = touches.first?.location(in: view) else { return }
    if !gliding {
      guard abs(point.x - began.x) >= Self.glidesFrom else { return }
      gliding = true
    }
    let now = tab(at: point)
    guard now != on else { return }
    on = now
    passed = true
    guard now != nil else { return }
    tick.selectionChanged()
    tick.prepare()
  }

  override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent) {
    let far = touches.first.map { abs($0.location(in: view).x - began.x) > Self.taps } ?? false
    LastFinger.shared.lifted(glided: passed || far)
    state = .failed
  }
  override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent) {
    state = .failed
  }

  /** Which tab a point is on: the one whose name stands nearest. The names are where Apple put them, in any language and at any width. */
  private func tab(at point: CGPoint) -> Int? {
    guard let bar = view as? UITabBar, point.y > -Self.over, point.y < bar.bounds.height + Self.over else { return nil }
    let titles = (bar.items ?? []).map { $0.title ?? "" }
    var nearest: Int?
    var least = CGFloat.greatestFiniteMagnitude
    func look(_ view: UIView) {
      if let label = view as? UILabel, let text = label.text, let index = titles.firstIndex(of: text) {
        let away = abs(label.convert(CGPoint(x: label.bounds.midX, y: 0), to: bar).x - point.x)
        if away < least {
          least = away
          nearest = index
        }
      }
      view.subviews.forEach(look)
    }
    look(bar)
    return least <= Self.beside ? nearest : nil
  }
}

/** What the app can ask (modules/tab-feel/index.ts). */
public class TabFeelModule: Module {
  public func definition() -> ModuleDefinition {
    Name("MuhasabahTabFeel")

    AsyncFunction("start") { () -> Bool in
      func bars(in view: UIView) -> [UITabBar] {
        (view as? UITabBar).map { [$0] } ?? view.subviews.flatMap(bars)
      }
      let windows = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.flatMap { $0.windows }
      let found = windows.flatMap(bars)
      for bar in found where !(bar.gestureRecognizers ?? []).contains(where: { $0 is TabWatcher }) {
        bar.addGestureRecognizer(TabWatcher())
      }
      return !found.isEmpty
    }.runOnQueue(.main)

    Function("glided") { () -> Bool in
      LastFinger.shared.glided
    }
  }
}
