import SwiftUI
import UIKit

/** The page before an app: what PauseActivity.kt draws on Android. It holds no words and no rules of its own. */
enum LabView { nonisolated(unsafe) static var close = false }
struct PauseView: View {
  let app: String
  @State var rules: ShortcutRules
  /** "See an example": nothing is opened or counted. */
  enum Example { case question, prayer }
  let example: Example?
  /** They stay in Muhasabah. Going on to the app ends the page by itself. */
  let stay: () -> Void

  @State private var card: ShortcutPlan.Card?
  @State private var left = 0
  /** They said no. Nobody but they can leave this app for the home screen. */
  @State private var closed = false
  /** They have to open it themselves: we have no address for it, or it didn't answer. */
  @State private var yourself = false
  @Environment(\.colorScheme) private var scheme

  private var words: ShortcutPlan.Words { rules.plan.words }
  private var name: String { PauseByShortcut.addresses[app]?.name ?? words.other }
  private var isPreview: Bool { example != nil }
  private var prayer: String? {
    switch example {
    case .question: nil
    case .prayer: asksAnyway ? nil : words.prayer.example
    case nil: rules.prayer?.title
    }
  }
  /** In an example, "I've prayed" goes on to the question, too. */
  @State private var asksAnyway = false
  private func named(_ s: String) -> String { s.replacingOccurrences(of: "{app}", with: name) }
  private func color(_ name: String) -> Color { Color(hex: rules.plan.colors[scheme == .dark ? "dark" : "light"]?[name]) ?? (name == "canvas" || name == "onAccent" ? Color(.systemBackground) : .primary) }

  var body: some View {
    GeometryReader { room in
      ScrollView {
        VStack(spacing: 0) {
          if !closed { Text(named(words.opening)).font(.subheadline.weight(.semibold)).foregroundStyle(color("inkMuted")) }
          Spacer(minLength: 32)
          middle
          Spacer(minLength: 32)
          buttons
        }
        .multilineTextAlignment(.center)
        .padding(24)
        .frame(maxWidth: 480, minHeight: room.size.height)
        .frame(maxWidth: .infinity)
      }
    }
    .background(color("canvas").ignoresSafeArea())
    .foregroundStyle(color("ink"))
    .onAppear {
      card = rules.plan.cards.randomElement()
      if LabView.close { DispatchQueue.main.asyncAfter(deadline: .now() + 2) { leave() } }
      left = Int(rules.plan.wait / 1000)
    }
    .task {
      while !Task.isCancelled {
        try? await Task.sleep(nanoseconds: 1_000_000_000)
        if left > 0 { left -= 1 }
      }
    }
  }

  @ViewBuilder private var middle: some View {
    if closed {
      title(named(words.closed))
      Text(words.home).foregroundStyle(color("inkMuted")).padding(.top, 12)
    } else if yourself {
      title(named(words.openYourself))
    } else if let prayer {
      title(prayer)
    } else if let card {
      switch card.kind {
      case "breath": Breath(ring: color("accentSoft"), core: color("accent"))
      case "dhikr":
        Text(card.arabic ?? "").font(.system(size: 44)).environment(\.layoutDirection, .rightToLeft).environment(\.locale, Locale(identifier: "ar"))
        Text(card.title ?? "").font(.headline).padding(.top, 4)
        Text(card.line ?? "").foregroundStyle(color("inkMuted")).padding(.top, 4)
      case "verse":
        title(card.body ?? "")
        Text(card.source ?? "").font(.footnote).foregroundStyle(color("inkMuted")).padding(.top, 16)
      default: title(card.body ?? "")
      }
      Text(named(words.ask)).font(.title3.weight(.semibold)).accessibilityAddTraits(.isHeader).padding(.top, 36)
    }
  }

  private func title(_ s: String) -> some View {
    Text(s).font(.system(.title, design: .serif)).accessibilityAddTraits(.isHeader)
  }

  @ViewBuilder private var buttons: some View {
    VStack(spacing: 12) {
      if !yourself && !closed {
        Button { leave() } label: { wide(prayer == nil ? words.leave : words.prayer.first, fill: "accent", ink: "onAccent") }
        if prayer != nil {
          Button {
            asksAnyway = true
            keep { $0.havePrayed() }
          } label: { wide(words.prayer.prayed, fill: "accentSoft", ink: "accent") }
        }
        Button { go() } label: { wide(left > 0 ? waiting : prayer == nil ? words.open : named(words.prayer.open), fill: nil, ink: left > 0 ? "inkMuted" : "accent") }
          .disabled(left > 0)
      }
    }
    .buttonStyle(.plain)
  }
  private var waiting: String { left == 1 ? words.openInOne : words.openIn.replacingOccurrences(of: "{n}", with: "\(left)") }

  private func wide(_ s: String, fill: String?, ink: String) -> some View {
    Text(s).font(.headline).foregroundStyle(color(ink)).frame(maxWidth: .infinity, minHeight: 52).padding(.horizontal, 12)
      .background(fill.map(color) ?? .clear, in: Capsule()).contentShape(Capsule())
  }

  /** A preview changes nothing. */
  private func keep(_ change: (inout ShortcutRules) -> Void) {
    var next = rules
    change(&next)
    rules = next
    if !isPreview { ShortcutShelf.shared.change { $0 = next.state } }
  }

  private func leave() {
    if isPreview { return stay() }
    keep { $0.leave() }
    closed = true
  }

  private func go() {
    if isPreview { return stay() }
    // Written down first: opening it runs our action again
    keep { $0.go(to: app) }
    guard let url = PauseByShortcut.addresses[app].flatMap({ URL(string: $0.url) }) else {
      yourself = true
      return
    }
    UIApplication.shared.open(url) { opened in
      if !opened { yourself = true }
    }
  }
}

/** A circle that grows and rests again, slowly. Still for someone who asked their iPhone for less motion. */
private struct Breath: View {
  let ring: Color
  let core: Color
  @State private var isIn = false
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    ZStack {
      Circle().fill(ring).frame(width: 180, height: 180).scaleEffect(still ? 0.85 : isIn ? 1 : 0.6).animation(still ? nil : .easeInOut(duration: 4).repeatForever(), value: isIn)
      Circle().fill(core).frame(width: 64, height: 64)
    }
    .accessibilityHidden(true)
    .onAppear { isIn = true }
  }
}

private extension Color {
  /** "#2C5D5B" */
  init?(hex: String?) {
    guard let hex, hex.hasPrefix("#"), hex.count == 7, let n = UInt32(hex.dropFirst(), radix: 16) else { return nil }
    self.init(red: Double(n >> 16 & 255) / 255, green: Double(n >> 8 & 255) / 255, blue: Double(n & 255) / 255)
  }
}
