/* Background Web Push & Lock-Screen Cellular Call Handler (iOS PWA + Android + Desktop) */

var PENDING_CALL_CACHE = "wa-push-state-v1";
var PENDING_CALL_URL = "/__wa_pending_call__";

self.addEventListener("install", function () {
  self.skipWaiting();
});

self.addEventListener("activate", function (event) {
  event.waitUntil(self.clients.claim());
});

function savePendingCallState(obj) {
  try {
    return caches.open(PENDING_CALL_CACHE).then(function (cache) {
      return cache.put(
        PENDING_CALL_URL,
        new Response(JSON.stringify(obj), {
          headers: { "Content-Type": "application/json" },
        })
      );
    });
  } catch (e) {
    return Promise.resolve();
  }
}

function clearPendingCallState() {
  try {
    return caches.open(PENDING_CALL_CACHE).then(function (cache) {
      return cache.delete(PENDING_CALL_URL);
    });
  } catch (e) {
    return Promise.resolve();
  }
}

function closeNotificationsForCall(callId, chatId, fallbackTag) {
  return self.registration.getNotifications().then(function (list) {
    for (var i = 0; i < list.length; i++) {
      var n = list[i];
      var d = n.data || {};
      if (
        (callId && d.callId === callId) ||
        (chatId && d.kind === "call" && d.chatId === chatId) ||
        (fallbackTag && n.tag === fallbackTag)
      ) {
        n.close();
      }
    }
  });
}

self.addEventListener("push", function (event) {
  var payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch (e) {
      payload = {
        title: "WhatsApp Shqip E2EE",
        body: event.data.text() || "Mesazh i ri i enkriptuar",
      };
    }
  }

  var kind = payload.kind || "message";
  var isCall = kind === "call";
  var isCallEnded = kind === "call_ended";
  var title = isCall || isCallEnded ? (payload.title || "WhatsApp Shqip") : "WhatsApp Shqip";
  var chatId = payload.chatId || "";
  var callId = payload.callId || "";
  var callType = payload.callType || "audio";
  var declineToken = payload.declineToken || "";
  var ringPulse = Number(payload.ringPulse || 1);
  var baseTag =
    payload.tag ||
    (chatId ? (isCall || isCallEnded ? "call_" + chatId : "chat_" + chatId) : "wa_msg");
  // Distinct tag per wave forces both iOS APNs & Android Chrome to replay sound/vibration on each ring wave
  var waveTag = isCall && callId ? "call_" + callId + "_w" + ringPulse : baseTag;

  var url = chatId
    ? "/?chat=" +
      encodeURIComponent(chatId) +
      (isCall && callId
        ? "&callId=" +
          encodeURIComponent(callId) +
          "&callType=" +
          encodeURIComponent(callType) +
          "&senderName=" +
          encodeURIComponent(payload.senderName || title)
        : "")
    : "/";

  if (isCallEnded) {
    event.waitUntil(
      clearPendingCallState().then(function () {
        return closeNotificationsForCall(callId, chatId, baseTag).then(function () {
          // iOS Safari requires every push event to display a notification cleanly
          return self.registration.showNotification(title || "WhatsApp Shqip", {
            body: payload.body || "Thirrja përfundoi",
            icon: "/pwa-192x192.png",
            badge: "/pwa-192x192.png",
            tag: baseTag,
            renotify: false,
            requireInteraction: false,
            data: {
              url: chatId ? "/?chat=" + encodeURIComponent(chatId) : "/",
              chatId: chatId,
              kind: "message",
            },
          });
        });
      })
    );
    return;
  }

  var isSilent = !isCall && Boolean(payload.silent);
  var options = {
    body: isCall ? (payload.body || "Po bie zilja... Prek Përgjigju ose Refuzo") : "",
    icon: "/pwa-192x192.png",
    badge: "/pwa-192x192.png",
    tag: isCall ? waveTag : "wa_shqip_msg_privacy",
    renotify: true,
    requireInteraction: isCall,
    silent: isSilent,
    vibrate: isCall
      ? [900, 240, 900, 240, 900, 750, 900, 240, 900]
      : isSilent
      ? []
      : [180, 80, 180],
    actions: isCall
      ? [
          { action: "answer", title: "📞 Përgjigju" },
          { action: "decline", title: "❌ Refuzo" },
        ]
      : [],
    data: {
      url: url,
      chatId: chatId,
      kind: kind,
      callId: callId,
      callType: callType,
      senderName: isCall ? (payload.senderName || title) : "WhatsApp Shqip",
      senderInitials: payload.senderInitials || "W",
      senderColor: payload.senderColor || "#008069",
      declineToken: declineToken,
    },
  };

  var showStep = isCall
    ? closeNotificationsForCall(callId, chatId, baseTag).then(function () {
        return self.registration.showNotification(title, options);
      })
    : self.registration.showNotification("WhatsApp Shqip", options);

  var notifyTasks = [showStep];
  if (isCall && chatId && callId) {
    notifyTasks.push(
      savePendingCallState({
        type: "OPEN_CALL",
        chatId: chatId,
        callId: callId,
        callType: callType,
        callAction: "open",
        senderName: payload.senderName || title,
        senderInitials: payload.senderInitials || "U",
        senderColor: payload.senderColor || "#008069",
        createdAt: Date.now(),
      })
    );
  }

  event.waitUntil(Promise.all(notifyTasks));
});

self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  var data = event.notification.data || {};
  var chatId = data.chatId || "";
  var action = event.action || "open";
  var isCall = data.kind === "call";

  // Direct Lock-Screen Decline without forcing the user to unlock or open the app window
  if (isCall && action === "decline") {
    var declineTasks = [
      clearPendingCallState(),
      closeNotificationsForCall(data.callId || "", chatId, event.notification.tag),
    ];
    if (data.declineToken && data.callId && chatId) {
      declineTasks.push(
        fetch("/api/calls/decline-push", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            callId: data.callId,
            chatId: chatId,
            declineToken: data.declineToken,
          }),
        }).catch(function () {})
      );
    }
    declineTasks.push(
      self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (clientList) {
        for (var i = 0; i < clientList.length; i++) {
          clientList[i].postMessage({
            type: "CALL_DECLINED_FROM_PUSH",
            callId: data.callId || "",
            chatId: chatId,
          });
        }
      })
    );
    event.waitUntil(Promise.all(declineTasks));
    return;
  }

  var query = chatId
    ? "/?chat=" +
      encodeURIComponent(chatId) +
      (isCall && data.callId
        ? "&callId=" +
          encodeURIComponent(data.callId) +
          "&callType=" +
          encodeURIComponent(data.callType || "audio") +
          "&callAction=" +
          encodeURIComponent(action) +
          "&senderName=" +
          encodeURIComponent(data.senderName || "")
        : "")
    : "/";

  var pendingObj =
    isCall && chatId && data.callId
      ? {
          type: "OPEN_CALL",
          chatId: chatId,
          callId: data.callId,
          callType: data.callType || "audio",
          callAction: action,
          senderName: data.senderName || "",
          senderInitials: data.senderInitials || "U",
          senderColor: data.senderColor || "#008069",
          createdAt: Date.now(),
        }
      : chatId
      ? {
          type: "OPEN_CHAT",
          chatId: chatId,
          createdAt: Date.now(),
        }
      : null;

  event.waitUntil(
    (pendingObj ? savePendingCallState(pendingObj) : Promise.resolve())
      .then(function () {
        if (isCall) {
          return closeNotificationsForCall(data.callId || "", chatId, event.notification.tag);
        }
      })
      .then(function () {
        return self.clients
          .matchAll({ type: "window", includeUncontrolled: true })
          .then(function (clientList) {
            for (var i = 0; i < clientList.length; i++) {
              var client = clientList[i];
              if ("focus" in client) {
                client.focus();
                client.postMessage({
                  type: isCall ? "OPEN_CALL" : "OPEN_CHAT",
                  chatId: chatId,
                  callId: data.callId || "",
                  callType: data.callType || "audio",
                  callAction: action,
                  senderName: data.senderName || "",
                });
                return;
              }
            }
            if (self.clients.openWindow) {
              return self.clients.openWindow(query);
            }
          });
      })
  );
});

self.addEventListener("pushsubscriptionchange", function (event) {
  var oldKey =
    event.oldSubscription &&
    event.oldSubscription.options &&
    event.oldSubscription.options.applicationServerKey;
  if (!oldKey) return;
  event.waitUntil(
    self.registration.pushManager
      .subscribe({
        userVisibleOnly: true,
        applicationServerKey: oldKey,
      })
      .then(function (newSub) {
        return self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
          for (var i = 0; i < list.length; i++) {
            list[i].postMessage({
              type: "PUSH_SUBSCRIPTION_CHANGED",
              subscription: newSub.toJSON(),
            });
          }
        });
      })
      .catch(function () {})
  );
});
