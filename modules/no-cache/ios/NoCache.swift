import ExpoModulesCore
import UIKit

/**
 * An iPhone writes answers from the internet to a file of its own (Library/Caches/…/Cache.db), readable, and signing out
 * doesn't reach it. Our server asks for that not to happen. The app doesn't rely on being asked: it has no such file,
 * from before its first request. Android has none unless an app sets one up.
 */
public class NoCacheAppDelegateSubscriber: ExpoAppDelegateSubscriber {
  public func application(_ application: UIApplication, willFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
    URLCache.shared.removeAllCachedResponses()
    URLCache.shared = URLCache(memoryCapacity: 0, diskCapacity: 0)
    return true
  }
}
