import SwiftUI
import Capacitor

@main
struct CapacitorApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) var appDelegate

    var body: some Scene {
        WindowGroup {
            // The screens leave no room for the clock and the Dynamic Island, so
            // the web view starts below them. The bottom is theirs to pad.
            ZStack {
                Color(red: 6 / 255, green: 29 / 255, blue: 18 / 255)
                    .ignoresSafeArea()
                CapacitorView()
                    .ignoresSafeArea(.all, edges: [.horizontal, .bottom])
            }
                .preferredColorScheme(.dark)
                .onOpenURL { url in
                    SceneDelegateProxy.shared.handle(openURL: url)
                }
                .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { activity in
                    SceneDelegateProxy.shared.handle(userActivity: activity)
                }
        }
    }
}
