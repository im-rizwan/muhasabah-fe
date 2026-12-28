import SwiftUI
import UIKit

/** The page before an app: what PauseActivity.kt draws on Android. It holds no words and no rules of its own. */
struct PauseView: View {
  let app: String
  @State var rules: ShortcutRules
  let isPreview: Bool
  /** They stay in Muhasabah. Going on to the app ends the page by itself. */
  let stay: () -> Void

  @State private var card: ShortcutPlan.Card?
  @State private var left = 0
  @State private var count = 0
  /** They have to open it themselves: we have no address for it, or it didn't answer. */
  @State private var yourself = false
  @Environment(\.colorScheme) private var scheme

  private var words: ShortcutPlan.Words { rules.plan.words }
  private var name: String { PauseByShortcut.addresses[app]?.name ?? words.other }
  private var prayer: PausePlan.Prayer? { isPreview ? nil : rules.prayer }
  private func named(_ s: String) -> String { s.replacingOccurrences(of: "{app}", with: name) }
  private func color(_ name: String) -> Color { Color(hex: rules.plan.colors[scheme == .dark ? "dark" : "light"]?[name]) ?? (name == "canvas" || name == "onAccent" ? Color(.systemBackground) : .primary) }

  var body: some View {
    GeometryReader { room in
      ScrollView {
        VStack(spacing: 0) {
          Text(named(words.before)).font(.subheadline).foregroundStyle(color("inkMuted"))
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
    if yourself {
      title(named(words.openYourself))
    } else if let prayer {
      title(prayer.title)
      if !prayer.body.isEmpty { Text(prayer.body).foregroundStyle(color("inkMuted")).padding(.top, 12) }
    } else if let card {
      switch card.kind {
      case "breath":
        Breath(words: (card.in ?? "", card.out ?? ""), fill: color("accentSoft"), ink: color("accent"))
        title(card.body ?? "").padding(.top, 32)
      case "dhikr":
        dhikr(card)
      case "verse":
        title(card.body ?? "")
        Text(card.source ?? "").foregroundStyle(color("inkMuted")).padding(.top, 12)
        invite(card)
      default:
        title(card.body ?? "")
      }
    }
  }

  private func title(_ s: String) -> some View {
    Text(s).font(.system(.title, design: .serif)).accessibilityAddTraits(.isHeader)
  }
  @ViewBuilder private func invite(_ card: ShortcutPlan.Card) -> some View {
    if let line = card.invite { Text(line).font(.subheadline).foregroundStyle(color("inkMuted")).padding(.top, 20) }
  }

  @ViewBuilder private func dhikr(_ card: ShortcutPlan.Card) -> some View {
    let times = card.times ?? 1
    let said = count >= times
    Button {
      if !said { count += 1 }
    } label: {
      VStack(spacing: 12) {
        Text(card.arabic ?? "").font(.system(size: 40)).environment(\.layoutDirection, .rightToLeft).environment(\.locale, Locale(identifier: "ar"))
        Text(card.title ?? "").font(.system(.title2, design: .serif))
        Text(said ? card.done ?? "" : (card.of ?? "").replacingOccurrences(of: "{n}", with: "\(count)")).foregroundStyle(color("inkMuted"))
      }
      .padding(28)
      .frame(maxWidth: .infinity)
      .background(color("accentSoft"), in: RoundedRectangle(cornerRadius: 24))
    }
    .buttonStyle(.plain)
    .accessibilityHint(said ? "" : card.press ?? "")
    invite(card)
  }

  @ViewBuilder private var buttons: some View {
    VStack(spacing: 12) {
      if !yourself {
        Button { leave() } label: { wide(prayer == nil ? words.leave : words.prayer.first, fill: "accent", ink: "onAccent") }
        if prayer != nil { Button { keep { $0.havePrayed() } } label: { wide(words.prayer.prayed, fill: "accentSoft", ink: "accent") } }
        Button { go() } label: { wide(left > 0 ? named(words.openIn).replacingOccurrences(of: "{n}", with: "\(left)") : named(words.open), fill: nil, ink: "accent") }
          .disabled(left > 0)
          .opacity(left > 0 ? 0.6 : 1)
        Button {
          keep { $0.rest() }
          go()
        } label: { Text(words.rest).font(.subheadline).foregroundStyle(color("inkMuted")).padding(8) }
      }
    }
    .buttonStyle(.plain)
  }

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
    keep { $0.leave() }
    stay()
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

/** In for four seconds, out for four. Still for someone who asked their iPhone for less motion. */
private struct Breath: View {
  let words: (String, String)
  let fill: Color
  let ink: Color
  @State private var isIn = false
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    ZStack {
      Circle().fill(fill).frame(width: 200, height: 200).scaleEffect(still ? 0.85 : isIn ? 1 : 0.6).animation(.easeInOut(duration: 4), value: isIn)
      Text(isIn ? words.0 : words.1).font(.headline).foregroundStyle(ink)
    }
    .accessibilityElement(children: .combine)
    .task {
      while !Task.isCancelled {
        // Only the circle moves: two words fading into each other for four seconds can't be read
        isIn.toggle()
        try? await Task.sleep(nanoseconds: 4_000_000_000)
      }
    }
  }
}

private extension Color {
  /** "#2C5D5B" */
  init?(hex: String?) {
    guard let hex, hex.hasPrefix("#"), hex.count == 7, let n = UInt32(hex.dropFirst(), radix: 16) else { return nil }
    self.init(red: Double(n >> 16 & 255) / 255, green: Double(n >> 8 & 255) / 255, blue: Double(n & 255) / 255)
  }
}
