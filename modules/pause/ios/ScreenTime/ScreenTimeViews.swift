import DeviceActivity
import ExpoModulesCore
import FamilyControls
import ManagedSettings
import SwiftUI
import UIKit

struct ChooseApps: View {
  let title: String
  @State var chosen: FamilyActivitySelection
  let done: (FamilyActivitySelection?) -> Void

  var body: some View {
    NavigationStack {
      FamilyActivityPicker(selection: $chosen)
        .navigationTitle(title)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
          ToolbarItem(placement: .cancellationAction) { Button("Cancel") { done(nil) } }
          ToolbarItem(placement: .confirmationAction) { Button("Done") { done(chosen) } }
        }
    }
  }
}

/** The room on our page where Apple's part draws how long the iPhone was used (Extensions/MuhasabahPauseReport). */
final class PhoneUseReport: ExpoView {
  private var host: UIHostingController<DeviceActivityReport>?

  /** 0 is today, 1 yesterday; below 0 the usual day of the last seven. */
  var day = 0 { didSet { if day != oldValue || host == nil { draw() } } }

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    draw()
  }

  private func draw() {
    let calendar = Calendar.current
    let today = calendar.startOfDay(for: Date())
    func start(_ back: Int) -> Date { calendar.date(byAdding: .day, value: -back, to: today)! }
    let span = day < 0 ? DateInterval(start: start(7), end: today) : DateInterval(start: start(day), end: day == 0 ? Date() : start(day - 1))
    let report = DeviceActivityReport(DeviceActivityReport.Context("pause.day"), filter: DeviceActivityFilter(segment: .daily(during: span)))
    if let host { return host.rootView = report }
    let new = UIHostingController(rootView: report)
    new.view.backgroundColor = .clear
    addSubview(new.view)
    host = new
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    host?.view.frame = bounds
  }
}

/** The name and the picture of one thing they chose. Apple draws them: we hold only its sealed name. */
final class ChosenLabel: ExpoView {
  private var host: UIHostingController<ChosenLabelView>?

  /** "app", "group" or "site", then a space and the sealed name. */
  var item = "" { didSet { if item != oldValue { draw() } } }

  private func draw() {
    let view = ChosenLabelView(item: item)
    if let host { return host.rootView = view }
    let new = UIHostingController(rootView: view)
    new.view.backgroundColor = .clear
    addSubview(new.view)
    host = new
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    host?.view.frame = bounds
  }
}

struct ChosenLabelView: View {
  let item: String

  var body: some View {
    let parts = item.split(separator: " ", maxSplits: 1).map(String.init)
    let sealed = parts.count == 2 ? Data(base64Encoded: parts[1]) : nil
    Group {
      switch parts.first {
      case "app": if let token = open(ApplicationToken.self, sealed) { Label(token) }
      case "group": if let token = open(ActivityCategoryToken.self, sealed) { Label(token) }
      case "site": if let token = open(WebDomainToken.self, sealed) { Label(token) }
      default: EmptyView()
      }
    }
    .lineLimit(1)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
  }

  private func open<T: Decodable>(_ type: T.Type, _ data: Data?) -> T? { data.flatMap { try? JSONDecoder().decode(type, from: $0) } }
}
