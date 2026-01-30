const WebSocket = require("ws");
const url = require("url");
const Message = require("../models/Message");
const User = require("../models/User");

const clients = new Map();

function sendSystemUpdate(targetUserId, payload) {
  const receiverSocket = clients.get(targetUserId);
  if (receiverSocket && receiverSocket.readyState === WebSocket.OPEN) {
    try {
      receiverSocket.send(JSON.stringify(payload));
      console.log(`Sent system update to ${targetUserId}:`, payload);
      return true;
    } catch (err) {
      console.error(`Failed to send system update to ${targetUserId}`, err);
      return false;
    }
  } else {
    console.log(
      `Could not send system update: User ${targetUserId} is not connected.`,
    );
    return false;
  }
}

const sendMessageToUser = (userId, message) => {
  const client = clients.get(userId);
  if (client && client.readyState === WebSocket.OPEN) {
    console.log(`Sending WebSocket message to ${userId}:`, message);
    client.send(JSON.stringify(message));
  } else {
    console.log(
      `Could not send WebSocket message: User ${userId} is not connected.`,
    );
  }
};

function setupWebSocket(server, admin) {
  const wss = new WebSocket.Server({ server });

  wss.on("connection", async (ws, req) => {
    const parameters = new url.URL(req.url, `http://${req.headers.host}`)
      .searchParams;
    const userId = parameters.get("userId");

    if (!userId) {
      return ws.terminate();
    }

    clients.set(userId, ws);
    console.log(`Client connected with userId: ${userId}`);

    try {
      const user = await User.findByIdAndUpdate(
        userId,
        { status: "Online" },
        { new: true },
      );
      if (user && user.partnerId) {
        sendSystemUpdate(user.partnerId.toString(), {
          type: "PARTNER_STATUS_CHANGED",
          payload: { userId: user._id, status: "Online" },
        });
      }
    } catch (err) {
      console.error(`Failed to update status for user ${userId}`, err);
    }

    ws.on("message", async (message) => {
      try {
        const data = JSON.parse(message.toString());
        // 1. Capture the temporary ID from the client. The client will send it in the "_id" field.
        const { senderId, receiverId, text, _id: tempId } = data;

        const conversationId = [senderId, receiverId].sort().join("_");
        const sender = await User.findById(senderId);

        if (
          sender &&
          sender.partnerId &&
          sender.partnerId.toString() === receiverId
        ) {
          const lastMessage = await Message.findOne({ conversationId }).sort({
            timestamp: -1,
          });
          let currentStreak = sender.streakInDays || 0;

          if (lastMessage) {
            const lastMessageDate = lastMessage.timestamp;
            const now = new Date();
            const isSameDay =
              lastMessageDate.getFullYear() === now.getFullYear() &&
              lastMessageDate.getMonth() === now.getMonth() &&
              lastMessageDate.getDate() === now.getDate();

            if (!isSameDay) {
              const yesterday = new Date();
              yesterday.setDate(now.getDate() - 1);
              const isConsecutiveDay =
                lastMessageDate.getFullYear() === yesterday.getFullYear() &&
                lastMessageDate.getMonth() === yesterday.getMonth() &&
                lastMessageDate.getDate() === yesterday.getDate();

              currentStreak = isConsecutiveDay ? currentStreak + 1 : 1;
            }
          } else {
            currentStreak = 1;
          }

          if (sender.streakInDays !== currentStreak) {
            await User.updateMany(
              { _id: { $in: [senderId, receiverId] } },
              { streakInDays: currentStreak },
            );
            console.log(
              `Streak for partners ${senderId} & ${receiverId} updated to ${currentStreak}`,
            );
          }
        }

        const newMessage = new Message({
          conversationId,
          senderId,
          receiverId,
          text,
        });
        await newMessage.save();

        // 2. Create a response object that includes the echoed tempId.
        const messagePayload = {
          ...newMessage.toObject(),
          tempId: tempId, // Echo the client's temporary ID
        };

        const receiverSocket = clients.get(receiverId);
        if (receiverSocket && receiverSocket.readyState === WebSocket.OPEN) {
          receiverSocket.send(JSON.stringify(messagePayload));
        } else {
          console.log(
            `User ${receiverId} is offline. Sending FCM notification.`,
          );
          try {
            const receiver = await User.findById(receiverId);
            if (receiver && receiver.fcmToken) {
              const fcmMessage = {
                notification: {
                  title: `New message from ${sender.name}`,
                  body: newMessage.text,
                },
                token: receiver.fcmToken,
                data: {
                  messageId: newMessage._id.toString(),
                },
              };
              admin.messaging().send(fcmMessage);
            }
          } catch (fcmError) {
            console.error("Error sending FCM message:", fcmError);
          }
        }

        // 3. Send the rich payload back to the sender as well.
        ws.send(JSON.stringify(messagePayload));
      } catch (err) {
        console.error("Error processing message:", err);
      }
    });

    ws.on("close", async () => {
      try {
        const user = await User.findByIdAndUpdate(userId, { status: "Offline" });
        if (user && user.partnerId) {
          sendSystemUpdate(user.partnerId.toString(), {
            type: "PARTNER_STATUS_CHANGED",
            payload: { userId: user._id, status: "Offline" },
          });
        }
      } catch (err) {
        console.error(`Failed to update status for user ${userId}`, err);
      }
      clients.delete(userId);
      console.log(`Client disconnected: ${userId}`);
    });
  });

  console.log("Private chat WebSocket server is running.");
}

module.exports = { setupWebSocket, sendSystemUpdate, sendMessageToUser };
