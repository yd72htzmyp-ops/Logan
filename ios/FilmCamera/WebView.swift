import SwiftUI
import WebKit
import Photos

/// Serves the bundled web app (index.html and fonts/) from a private URL scheme,
/// so the page gets a stable origin: camera access, localStorage and IndexedDB all work offline.
private let scheme = "filmcam"

struct WebView: UIViewRepresentable {
    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(context.coordinator, forURLScheme: scheme)
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.userContentController.addScriptMessageHandler(context.coordinator, contentWorld: .page, name: "savePhoto")

        let web = WKWebView(frame: .zero, configuration: config)
        web.uiDelegate = context.coordinator
        web.isOpaque = false
        web.backgroundColor = .black
        web.scrollView.backgroundColor = .black
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.bounces = false
        web.scrollView.isScrollEnabled = false
        #if DEBUG
        if #available(iOS 16.4, *) { web.isInspectable = true }
        #endif
        web.load(URLRequest(url: URL(string: "\(scheme)://app/index.html")!))
        return web
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    @MainActor
    final class Coordinator: NSObject, WKURLSchemeHandler, WKUIDelegate, WKScriptMessageHandlerWithReply {

        // MARK: bundled files

        private static let types = [
            "html": "text/html; charset=utf-8",
            "css": "text/css; charset=utf-8",
            "js": "text/javascript; charset=utf-8",
            "woff2": "font/woff2",
            "png": "image/png",
            "jpg": "image/jpeg",
            "svg": "image/svg+xml",
            "json": "application/json",
        ]

        func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
            guard let url = urlSchemeTask.request.url, let root = Bundle.main.resourceURL?.standardizedFileURL else {
                urlSchemeTask.didFailWithError(URLError(.badURL)); return
            }
            var path = url.path
            if path.isEmpty || path == "/" { path = "/index.html" }
            let file = root.appendingPathComponent(String(path.dropFirst())).standardizedFileURL
            guard file.path.hasPrefix(root.path + "/"), let data = try? Data(contentsOf: file) else {
                urlSchemeTask.didFailWithError(URLError(.fileDoesNotExist)); return
            }
            let type = Self.types[file.pathExtension.lowercased()] ?? "application/octet-stream"
            let response = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1",
                                           headerFields: ["Content-Type": type, "Content-Length": String(data.count), "Cache-Control": "no-cache"])!
            urlSchemeTask.didReceive(response)
            urlSchemeTask.didReceive(data)
            urlSchemeTask.didFinish()
        }

        func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {}

        // MARK: camera

        /// The app already asked for camera access (NSCameraUsageDescription), so let the page use it without a second prompt.
        func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin,
                     initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType,
                     decisionHandler: @escaping (WKPermissionDecision) -> Void) {
            decisionHandler(origin.protocol == scheme ? .grant : .deny)
        }

        // MARK: save to Photos

        /// The page posts the developed photo as a data: URL; reply nil on success or an error message.
        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage,
                                   replyHandler: @escaping (Any?, String?) -> Void) {
            guard let body = message.body as? String, let comma = body.firstIndex(of: ","),
                  let data = Data(base64Encoded: String(body[body.index(after: comma)...])) else {
                replyHandler(nil, "That photo couldn\u{2019}t be read"); return
            }
            PHPhotoLibrary.requestAuthorization(for: .addOnly) { status in
                guard status == .authorized || status == .limited else {
                    DispatchQueue.main.async { replyHandler(nil, "Allow Photos access for Film in Settings to save") }
                    return
                }
                PHPhotoLibrary.shared().performChanges({
                    PHAssetCreationRequest.forAsset().addResource(with: .photo, data: data, options: nil)
                }) { ok, error in
                    DispatchQueue.main.async {
                        if ok { replyHandler(true, nil) } else { replyHandler(nil, error?.localizedDescription ?? "Couldn\u{2019}t save that one") }
                    }
                }
            }
        }
    }
}
