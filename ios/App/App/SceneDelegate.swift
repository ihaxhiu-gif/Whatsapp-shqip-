import UIKit
import Capacitor

class MainBridgeViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(NativeCallBridgePlugin.shared)
    }

    override open func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        SceneDelegate.setScreenProtection(SceneDelegate.isScreenProtectionEnabled)
    }
}

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    private static weak var activeDelegate: SceneDelegate?
    static private(set) var isScreenProtectionEnabled: Bool = true

    var window: UIWindow?
    private weak var originalWindowSuperlayer: CALayer?
    private var secureField: UITextField?
    private var privacyShieldView: UIView?

    static func setScreenProtection(_ enabled: Bool) {
        isScreenProtectionEnabled = enabled
        activeDelegate?.applyScreenProtection(enabled)
    }

    func scene(
        _ scene: UIScene,
        willConnectTo session: UISceneSession,
        options connectionOptions: UIScene.ConnectionOptions
    ) {
        guard let windowScene = scene as? UIWindowScene else { return }
        SceneDelegate.activeDelegate = self

        let win = UIWindow(windowScene: windowScene)
        win.rootViewController = MainBridgeViewController()
        win.makeKeyAndVisible()
        self.window = win

        setupObservers()
        applyScreenProtection(SceneDelegate.isScreenProtectionEnabled)

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    deinit {
        NotificationCenter.default.removeObserver(self)
    }

    private func setupObservers() {
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(handleScreenCaptureChange),
            name: UIScreen.capturedDidChangeNotification,
            object: nil
        )
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(handleAppWillResignActive),
            name: UIApplication.willResignActiveNotification,
            object: nil
        )
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(handleAppDidBecomeActive),
            name: UIApplication.didBecomeActiveNotification,
            object: nil
        )
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(handleUserDidTakeScreenshot),
            name: UIApplication.userDidTakeScreenshotNotification,
            object: nil
        )
    }

    @objc private func handleScreenCaptureChange() {
        guard SceneDelegate.isScreenProtectionEnabled else {
            hidePrivacyShield()
            return
        }
        if UIScreen.main.isCaptured {
            showPrivacyShield(message: "Regjistrimi i ekranit është i bllokuar")
        } else {
            hidePrivacyShield()
        }
    }

    @objc private func handleAppWillResignActive() {
        guard SceneDelegate.isScreenProtectionEnabled else { return }
        showPrivacyShield(message: "WhatsApp Shqip · Pamja e mbrojtur")
    }

    @objc private func handleAppDidBecomeActive() {
        if !SceneDelegate.isScreenProtectionEnabled || !UIScreen.main.isCaptured {
            hidePrivacyShield()
        } else {
            showPrivacyShield(message: "Regjistrimi i ekranit është i bllokuar")
        }
    }

    @objc private func handleUserDidTakeScreenshot() {
        guard SceneDelegate.isScreenProtectionEnabled else { return }
        NativeCallBridgePlugin.shared.notifyScreenshotAttempt()
    }

    private func applyScreenProtection(_ enabled: Bool) {
        guard let win = window else { return }

        if enabled {
            if secureField == nil, let superlayer = win.layer.superlayer {
                originalWindowSuperlayer = superlayer
                let field = UITextField()
                field.isSecureTextEntry = true
                field.isUserInteractionEnabled = false
                if let secureSublayer = field.layer.sublayers?.last {
                    superlayer.addSublayer(field.layer)
                    secureSublayer.addSublayer(win.layer)
                    secureField = field
                }
            }
            if UIScreen.main.isCaptured {
                showPrivacyShield(message: "Regjistrimi i ekranit është i bllokuar")
            }
        } else {
            if let field = secureField, let origSuper = originalWindowSuperlayer {
                origSuper.addSublayer(win.layer)
                field.layer.removeFromSuperlayer()
                secureField = nil
            }
            hidePrivacyShield()
        }
    }

    private func showPrivacyShield(message: String) {
        guard let win = window else { return }
        if privacyShieldView == nil {
            let shield = UIView(frame: win.bounds)
            shield.autoresizingMask = [.flexibleWidth, .flexibleHeight]
            shield.backgroundColor = UIColor(red: 11/255, green: 20/255, blue: 26/255, alpha: 0.98)

            let label = UILabel()
            label.tag = 9001
            label.translatesAutoresizingMaskIntoConstraints = false
            label.textColor = .white
            label.font = UIFont.systemFont(ofSize: 16, weight: .semibold)
            label.textAlignment = .center
            label.numberOfLines = 2
            shield.addSubview(label)

            NSLayoutConstraint.activate([
                label.centerXAnchor.constraint(equalTo: shield.centerXAnchor),
                label.centerYAnchor.constraint(equalTo: shield.centerYAnchor),
                label.leadingAnchor.constraint(greaterThanOrEqualTo: shield.leadingAnchor, constant: 24),
                label.trailingAnchor.constraint(lessThanOrEqualTo: shield.trailingAnchor, constant: -24),
            ])
            privacyShieldView = shield
        }
        if let label = privacyShieldView?.viewWithTag(9001) as? UILabel {
            label.text = message
        }
        if let shield = privacyShieldView, shield.superview == nil {
            win.addSubview(shield)
        }
    }

    private func hidePrivacyShield() {
        privacyShieldView?.removeFromSuperview()
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}
