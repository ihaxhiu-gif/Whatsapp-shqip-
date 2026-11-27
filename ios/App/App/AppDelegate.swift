import UIKit
import AVFoundation
import CallKit
import PushKit
import UserNotifications
import Capacitor

@objc(NativeCallBridgePlugin)
public class NativeCallBridgePlugin: CAPPlugin, CAPBridgedPlugin {
    public static let shared = NativeCallBridgePlugin()

    public let identifier = "NativeCallBridgePlugin"
    public let jsName = "NativeCallBridge"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "stopRinging", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getPendingCallAction", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getPendingOpenChat", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getVoipToken", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setScreenProtection", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setCallLockScreenMode", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setCallAudioMode", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "startOngoingCallService", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stopOngoingCallService", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "checkFullScreenIntentPermission", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestFullScreenIntentPermission", returnType: CAPPluginReturnPromise),
    ]

    private let stateLock = NSLock()
    private var pendingCallAction: [String: Any]?
    private var pendingOpenChatId: String?
    private var latestVoipToken: String?
    private var bundleIdString: String = Bundle.main.bundleIdentifier ?? "al.whatsappshqip.e2ee"

    override public func load() {
        super.load()
        DispatchQueue.main.async {
            SceneDelegate.setScreenProtection(SceneDelegate.isScreenProtectionEnabled)
        }
    }

    @objc func stopRinging(_ call: CAPPluginCall) {
        AppDelegate.shared?.endAllActiveCalls()
        call.resolve()
    }

    @objc func getPendingCallAction(_ call: CAPPluginCall) {
        stateLock.lock()
        let pending = pendingCallAction
        pendingCallAction = nil
        stateLock.unlock()

        if let pending = pending {
            call.resolve(["pending": pending])
        } else {
            call.resolve([:])
        }
    }

    @objc func getPendingOpenChat(_ call: CAPPluginCall) {
        stateLock.lock()
        let chatId = pendingOpenChatId
        pendingOpenChatId = nil
        stateLock.unlock()

        if let chatId = chatId, !chatId.isEmpty {
            call.resolve(["chatId": chatId])
        } else {
            call.resolve([:])
        }
    }

    @objc func getVoipToken(_ call: CAPPluginCall) {
        stateLock.lock()
        let tok = latestVoipToken
        let bId = bundleIdString
        stateLock.unlock()

        if let tok = tok, !tok.isEmpty {
            call.resolve(["token": tok, "bundleId": bId])
        } else {
            call.resolve(["bundleId": bId])
        }
    }

    @objc func setScreenProtection(_ call: CAPPluginCall) {
        let enabled = call.getBool("enabled") ?? true
        DispatchQueue.main.async {
            SceneDelegate.setScreenProtection(enabled)
        }
        call.resolve()
    }

    @objc func setCallLockScreenMode(_ call: CAPPluginCall) {
        // CallKit manages iOS lockscreen call presentation natively
        call.resolve()
    }

    @objc func setCallAudioMode(_ call: CAPPluginCall) {
        let inCall = call.getBool("inCall") ?? false
        let speaker = call.getBool("speaker") ?? true
        DispatchQueue.main.async {
            let session = AVAudioSession.sharedInstance()
            do {
                if inCall {
                    try session.setCategory(
                        .playAndRecord,
                        mode: .voiceChat,
                        options: [.allowBluetooth, .allowBluetoothA2DP]
                    )
                    try session.setActive(true)
                    try session.overrideOutputAudioPort(speaker ? .speaker : .none)
                } else {
                    try session.overrideOutputAudioPort(.none)
                    try session.setActive(false, options: .notifyOthersOnDeactivation)
                }
            } catch {
                // Best-effort iOS audio route update
            }
        }
        call.resolve()
    }

    @objc func startOngoingCallService(_ call: CAPPluginCall) {
        // iOS uses UIBackgroundModes audio/voip + CallKit natively
        call.resolve()
    }

    @objc func stopOngoingCallService(_ call: CAPPluginCall) {
        call.resolve()
    }

    @objc func checkFullScreenIntentPermission(_ call: CAPPluginCall) {
        call.resolve([
            "granted": true,
            "needsPermission": false,
            "androidSdk": 0,
        ])
    }

    @objc func requestFullScreenIntentPermission(_ call: CAPPluginCall) {
        call.resolve()
    }

    public func updateVoipToken(_ token: String?, bundleId: String) {
        stateLock.lock()
        latestVoipToken = token
        bundleIdString = bundleId
        stateLock.unlock()

        guard let tok = token, !tok.isEmpty else { return }
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            if self.bridge != nil && self.hasListeners("voipTokenUpdated") {
                self.notifyListeners(
                    "voipTokenUpdated",
                    data: ["token": tok, "bundleId": bundleId],
                    retainUntilConsumed: true
                )
            }
        }
    }

    public func deliverCallAction(_ payload: [String: Any]) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            if self.bridge != nil && self.hasListeners("incomingCallAction") {
                self.notifyListeners("incomingCallAction", data: payload, retainUntilConsumed: true)
            } else {
                self.stateLock.lock()
                self.pendingCallAction = payload
                self.stateLock.unlock()
            }
        }
    }

    public func deliverOpenChat(_ chatId: String) {
        guard !chatId.isEmpty else { return }
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            if self.bridge != nil && self.hasListeners("openChatAction") {
                self.notifyListeners("openChatAction", data: ["chatId": chatId], retainUntilConsumed: true)
            } else {
                self.stateLock.lock()
                self.pendingOpenChatId = chatId
                self.stateLock.unlock()
            }
        }
    }

    public func notifyScreenshotAttempt() {
        DispatchQueue.main.async { [weak self] in
            self?.notifyListeners("screenshotAttempted", data: [:], retainUntilConsumed: false)
        }
    }
}

struct ActiveCallInfo {
    let uuid: UUID
    let callId: String
    let chatId: String
    let callType: String
    let callerName: String
    let callerInitials: String
    let callerColor: String
    let declineToken: String
    let declineUrl: String
    var wasAnswered: Bool
}

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate, UNUserNotificationCenterDelegate, CXProviderDelegate, PKPushRegistryDelegate {

    static weak var shared: AppDelegate?
    private static let defaultDeclineUrl =
        "https://ais-pre-ktt6avz7xnqqh2xu33kcba-84403499208.europe-west2.run.app/api/calls/decline-push"

    var window: UIWindow?
    private lazy var callProvider: CXProvider = {
        let config = CXProviderConfiguration(localizedName: "WhatsApp Shqip")
        config.supportsVideo = true
        config.maximumCallsPerCallGroup = 1
        config.maximumCallGroups = 1
        config.supportedHandleTypes = [.generic]
        let provider = CXProvider(configuration: config)
        provider.setDelegate(self, queue: nil)
        return provider
    }()
    private let callController = CXCallController()
    private let callsLock = NSLock()
    private var activeCallsByUUID: [UUID: ActiveCallInfo] = [:]
    private var voipRegistry: PKPushRegistry?

    func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
    ) -> Bool {
        AppDelegate.shared = self
        registerIncomingCallNotificationCategory()
        UNUserNotificationCenter.current().delegate = self

        let registry = PKPushRegistry(queue: .main)
        registry.delegate = self
        registry.desiredPushTypes = [.voIP]
        voipRegistry = registry

        return true
    }

    private func registerIncomingCallNotificationCategory() {
        let answerAction = UNNotificationAction(
            identifier: "answer",
            title: "Përgjigju",
            options: [.foreground]
        )
        let declineAction = UNNotificationAction(
            identifier: "decline",
            title: "Refuzo",
            options: [.destructive]
        )
        let incomingCallCategory = UNNotificationCategory(
            identifier: "INCOMING_CALL",
            actions: [answerAction, declineAction],
            intentIdentifiers: [],
            options: [.customDismissAction]
        )
        UNUserNotificationCenter.current().setNotificationCategories([incomingCallCategory])
    }

    func application(
        _ application: UIApplication,
        didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data
    ) {
        NotificationCenter.default.post(
            name: .capacitorDidRegisterForRemoteNotifications,
            object: deviceToken
        )
    }

    func application(
        _ application: UIApplication,
        didFailToRegisterForRemoteNotificationsWithError error: Error
    ) {
        NotificationCenter.default.post(
            name: .capacitorDidFailToRegisterForRemoteNotifications,
            object: error
        )
    }

    func application(
        _ application: UIApplication,
        didReceiveRemoteNotification userInfo: [AnyHashable: Any],
        fetchCompletionHandler completionHandler: @escaping (UIBackgroundFetchResult) -> Void
    ) {
        let type = stringValue(userInfo["type"])
        let callId = stringValue(userInfo["callId"])

        if type == "call_ended" && !callId.isEmpty {
            endIncomingCall(callId: callId)
            completionHandler(.newData)
            return
        }

        if type == "incoming_call" && !callId.isEmpty {
            reportIncomingCall(payload: userInfo, completion: nil)
            completionHandler(.newData)
            return
        }

        completionHandler(.noData)
    }

    func application(
        _ application: UIApplication,
        configurationForConnecting connectingSceneSession: UISceneSession,
        options: UIScene.ConnectionOptions
    ) -> UISceneConfiguration {
        let config = UISceneConfiguration(
            name: "Default Configuration",
            sessionRole: connectingSceneSession.role
        )
        config.delegateClass = SceneDelegate.self
        return config
    }

    // MARK: - PKPushRegistryDelegate (Full-Screen Lockscreen CallKit on VoIP Push)

    func pushRegistry(
        _ registry: PKPushRegistry,
        didUpdate pushCredentials: PKPushCredentials,
        for type: PKPushType
    ) {
        guard type == .voIP else { return }
        let hexToken = pushCredentials.token.map { String(format: "%02x", $0) }.joined()
        let bundleId = Bundle.main.bundleIdentifier ?? "al.whatsappshqip.e2ee"
        NativeCallBridgePlugin.shared.updateVoipToken(hexToken, bundleId: bundleId)
    }

    func pushRegistry(_ registry: PKPushRegistry, didInvalidatePushTokenFor type: PKPushType) {
        guard type == .voIP else { return }
        let bundleId = Bundle.main.bundleIdentifier ?? "al.whatsappshqip.e2ee"
        NativeCallBridgePlugin.shared.updateVoipToken(nil, bundleId: bundleId)
    }

    func pushRegistry(
        _ registry: PKPushRegistry,
        didReceiveIncomingPushWith payload: PKPushPayload,
        for type: PKPushType,
        completion: @escaping () -> Void
    ) {
        guard type == .voIP else {
            completion()
            return
        }
        reportIncomingCall(payload: payload.dictionaryPayload, completion: completion)
    }

    private func reportIncomingCall(payload: [AnyHashable: Any], completion: (() -> Void)?) {
        let callId = stringValue(payload["callId"])
        let chatId = stringValue(payload["chatId"])
        let callType = stringValue(payload["callType"]) == "video" ? "video" : "audio"
        let isGroup = stringValue(payload["isGroup"]) == "1"
        let chatName = stringValue(payload["chatName"])
        let callerName = nonEmpty(
            isGroup && !chatName.isEmpty ? chatName : stringValue(payload["callerName"]),
            fallback: "Thirrje hyrëse"
        )
        let callerInitials = nonEmpty(stringValue(payload["callerInitials"]), fallback: "U")
        let callerColor = nonEmpty(stringValue(payload["callerColor"]), fallback: "#008069")
        let declineToken = stringValue(payload["declineToken"])
        let declineUrl = stringValue(payload["declineUrl"])

        callsLock.lock()
        let alreadyActive = !callId.isEmpty && activeCallsByUUID.values.contains(where: { $0.callId == callId })
        callsLock.unlock()

        if alreadyActive {
            completion?()
            return
        }

        let uuid = UUID()
        let info = ActiveCallInfo(
            uuid: uuid,
            callId: callId,
            chatId: chatId,
            callType: callType,
            callerName: callerName,
            callerInitials: callerInitials,
            callerColor: callerColor,
            declineToken: declineToken,
            declineUrl: declineUrl,
            wasAnswered: false
        )

        callsLock.lock()
        activeCallsByUUID[uuid] = info
        callsLock.unlock()

        let update = CXCallUpdate()
        update.remoteHandle = CXHandle(type: .generic, value: callerName)
        update.localizedCallerName = callerName
        update.hasVideo = (callType == "video")
        update.supportsHolding = false
        update.supportsGrouping = false
        update.supportsUngrouping = false
        update.supportsDTMF = false

        callProvider.reportNewIncomingCall(with: uuid, update: update) { [weak self] error in
            if error != nil || callId.isEmpty || chatId.isEmpty {
                self?.callsLock.lock()
                self?.activeCallsByUUID.removeValue(forKey: uuid)
                self?.callsLock.unlock()
                if error == nil {
                    self?.callProvider.reportCall(with: uuid, endedAt: Date(), reason: .remoteEnded)
                }
            }
            completion?()
        }
    }

    // MARK: - UNUserNotificationCenterDelegate

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification,
        withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        completionHandler([.banner, .sound, .badge])
    }

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse,
        withCompletionHandler completionHandler: @escaping () -> Void
    ) {
        let userInfo = response.notification.request.content.userInfo
        let callId = stringValue(userInfo["callId"])
        let chatId = stringValue(userInfo["chatId"])
        let callType = stringValue(userInfo["callType"]) == "video" ? "video" : "audio"
        let callerName = nonEmpty(stringValue(userInfo["callerName"]), fallback: "Thirrje hyrëse")
        let callerInitials = nonEmpty(stringValue(userInfo["callerInitials"]), fallback: "U")
        let callerColor = nonEmpty(stringValue(userInfo["callerColor"]), fallback: "#008069")
        let declineToken = stringValue(userInfo["declineToken"])
        let declineUrl = stringValue(userInfo["declineUrl"])

        if !callId.isEmpty && !chatId.isEmpty {
            if response.actionIdentifier == "decline" {
                NativeCallBridgePlugin.shared.deliverCallAction([
                    "chatId": chatId,
                    "callId": callId,
                    "callType": callType,
                    "callAction": "decline",
                    "senderName": callerName,
                ])
                sendDeclinePushRequest(
                    callId: callId,
                    chatId: chatId,
                    declineToken: declineToken,
                    declineUrl: declineUrl
                )
            } else {
                let actionName = response.actionIdentifier == "answer" ? "answer" : "open"
                if actionName == "answer" {
                    configureVoipAudioSession()
                }
                NativeCallBridgePlugin.shared.deliverCallAction([
                    "chatId": chatId,
                    "callId": callId,
                    "callType": callType,
                    "callAction": actionName,
                    "senderName": callerName,
                    "senderInitials": callerInitials,
                    "senderColor": callerColor,
                ])
            }
        } else if !chatId.isEmpty {
            NativeCallBridgePlugin.shared.deliverOpenChat(chatId)
        }

        NotificationCenter.default.post(
            name: Notification.Name("didReceiveRemoteNotification"),
            object: userInfo
        )
        completionHandler()
    }

    // MARK: - CXProviderDelegate

    func providerDidReset(_ provider: CXProvider) {
        callsLock.lock()
        activeCallsByUUID.removeAll()
        callsLock.unlock()
    }

    func provider(_ provider: CXProvider, perform action: CXAnswerCallAction) {
        configureVoipAudioSession()

        callsLock.lock()
        var info = activeCallsByUUID[action.callUUID]
        if info != nil {
            info?.wasAnswered = true
            activeCallsByUUID[action.callUUID] = info
        }
        callsLock.unlock()

        if let info = info, !info.callId.isEmpty, !info.chatId.isEmpty {
            NativeCallBridgePlugin.shared.deliverCallAction([
                "chatId": info.chatId,
                "callId": info.callId,
                "callType": info.callType,
                "callAction": "answer",
                "senderName": info.callerName,
                "senderInitials": info.callerInitials,
                "senderColor": info.callerColor,
            ])
        }

        action.fulfill()
    }

    func provider(_ provider: CXProvider, perform action: CXEndCallAction) {
        callsLock.lock()
        let info = activeCallsByUUID.removeValue(forKey: action.callUUID)
        callsLock.unlock()

        if let info = info, !info.wasAnswered, !info.callId.isEmpty, !info.chatId.isEmpty {
            NativeCallBridgePlugin.shared.deliverCallAction([
                "chatId": info.chatId,
                "callId": info.callId,
                "callType": info.callType,
                "callAction": "decline",
                "senderName": info.callerName,
            ])
            sendDeclinePushRequest(
                callId: info.callId,
                chatId: info.chatId,
                declineToken: info.declineToken,
                declineUrl: info.declineUrl
            )
        }

        action.fulfill()
    }

    func endIncomingCall(callId: String) {
        callsLock.lock()
        let matchingUUIDs = activeCallsByUUID.values
            .filter { $0.callId == callId && !$0.wasAnswered }
            .map { $0.uuid }
        callsLock.unlock()

        for uuid in matchingUUIDs {
            callProvider.reportCall(with: uuid, endedAt: Date(), reason: .remoteEnded)
            callsLock.lock()
            activeCallsByUUID.removeValue(forKey: uuid)
            callsLock.unlock()
        }
    }

    func endAllActiveCalls() {
        callsLock.lock()
        let uuids = Array(activeCallsByUUID.keys)
        callsLock.unlock()

        for uuid in uuids {
            let endAction = CXEndCallAction(call: uuid)
            let transaction = CXTransaction(action: endAction)
            callController.request(transaction) { [weak self] _ in
                self?.callsLock.lock()
                self?.activeCallsByUUID.removeValue(forKey: uuid)
                self?.callsLock.unlock()
            }
        }
    }

    private func configureVoipAudioSession() {
        let session = AVAudioSession.sharedInstance()
        do {
            try session.setCategory(
                .playAndRecord,
                mode: .voiceChat,
                options: [.allowBluetooth, .defaultToSpeaker]
            )
            try session.setActive(true)
        } catch {
            // Audio session will retry cleanly when WebRTC activates media tracks
        }
    }

    private func sendDeclinePushRequest(
        callId: String,
        chatId: String,
        declineToken: String,
        declineUrl: String
    ) {
        guard !declineToken.isEmpty else { return }
        let targetStr = declineUrl.hasPrefix("https://")
            ? declineUrl
            : AppDelegate.defaultDeclineUrl
        guard let url = URL(string: targetStr) else { return }

        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.timeoutInterval = 8

        let body: [String: String] = [
            "callId": callId,
            "chatId": chatId,
            "declineToken": declineToken,
        ]
        request.httpBody = try? JSONSerialization.data(withJSONObject: body)

        URLSession.shared.dataTask(with: request).resume()
    }

    private func stringValue(_ raw: Any?) -> String {
        if let str = raw as? String { return str }
        if let num = raw as? NSNumber { return num.stringValue }
        return ""
    }

    private func nonEmpty(_ value: String, fallback: String) -> String {
        return value.isEmpty ? fallback : value
    }
}
