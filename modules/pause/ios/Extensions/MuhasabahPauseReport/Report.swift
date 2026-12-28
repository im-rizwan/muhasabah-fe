import DeviceActivity
import SwiftUI

/**
 How long the phone was used, drawn by Apple's part inside Muhasabah's page. The
 figures and the names of the apps can't leave it: neither the app nor anyone
 else ever gets them.
 */
@main
struct MuhasabahPauseReport: DeviceActivityReportExtension {
  var body: some DeviceActivityReportScene {
    UsualDay { UsualDayView(day: $0) }
  }
}

struct Day {
  struct App: Identifiable { let id: String; let name: String; let minutes: Int }
  var minutes = 0
  var apps: [App] = []
}

struct UsualDay: DeviceActivityReportScene {
  let context = DeviceActivityReport.Context("pause.usual")
  let content: (Day) -> UsualDayView

  func makeConfiguration(representing data: DeviceActivityResults<DeviceActivityData>) async -> Day {
    var days = 0
    var total: TimeInterval = 0
    var apps: [String: (String, TimeInterval)] = [:]
    for await device in data {
      for await segment in device.activitySegments where segment.totalActivityDuration > 0 {
        days += 1
        total += segment.totalActivityDuration
        for await category in segment.categories {
          for await app in category.applications {
            guard let id = app.application.bundleIdentifier, let name = app.application.localizedDisplayName else { continue }
            apps[id] = (name, (apps[id]?.1 ?? 0) + app.totalActivityDuration)
          }
        }
      }
    }
    let each = { (time: TimeInterval) in Int((time / 60 / Double(max(days, 1))).rounded()) }
    let top = apps.sorted { $0.value.1 > $1.value.1 }.prefix(5).map { Day.App(id: $0.key, name: $0.value.0, minutes: each($0.value.1)) }
    return Day(minutes: each(total), apps: top.filter { $0.minutes > 0 })
  }
}

struct UsualDayView: View {
  let day: Day
  private func words(_ minutes: Int) -> String { minutes < 60 ? "\(minutes) min" : minutes % 60 == 0 ? "\(minutes / 60) h" : "\(minutes / 60) h \(minutes % 60) min" }

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      Text(words(day.minutes)).font(.largeTitle)
      ForEach(day.apps) { app in
        VStack(alignment: .leading, spacing: 4) {
          HStack {
            Text(app.name)
            Spacer()
            Text(words(app.minutes)).foregroundStyle(.secondary)
          }
          ProgressView(value: Double(app.minutes), total: Double(max(day.apps.first?.minutes ?? 1, 1)))
        }
        .font(.subheadline)
        .accessibilityElement(children: .combine)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}
