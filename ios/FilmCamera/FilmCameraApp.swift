import SwiftUI

@main
struct FilmCameraApp: App {
    var body: some Scene {
        WindowGroup {
            ZStack {
                Color.black.ignoresSafeArea()
                WebView().ignoresSafeArea()
            }
            .preferredColorScheme(.dark)
        }
    }
}
