import DeviceActivity
import ExpoModulesCore
import FamilyControls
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

/** The room on our page where Apple's part draws the phone's use (Extensions/MuhasabahPauseReport). */
final class UsualDayReport: ExpoView {
  private var host: UIViewController?

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    let calendar = Calendar.current
    let today = calendar.startOfDay(for: Date())
    let week = DateInterval(start: calendar.date(byAdding: .day, value: -7, to: today)!, end: today)
    let report = UIHostingController(rootView: DeviceActivityReport(DeviceActivityReport.Context("pause.usual"), filter: DeviceActivityFilter(segment: .daily(during: week))))
    report.view.backgroundColor = .clear
    addSubview(report.view)
    host = report
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    host?.view.frame = bounds
  }
}
