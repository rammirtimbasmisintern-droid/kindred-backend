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
        // Check for the incoming message type
        const messageType = data.type;

        if (messageType === "TYPING_START" || messageType === "TYPING_END") {
          const { receiverId, senderId } = data.payload;
          const targetSocket = clients.get(receiverId);

          if (targetSocket && targetSocket.readyState === WebSocket.OPEN) {
            targetSocket.send(
              JSON.stringify({
                // CORRECT: Use the 'messageType' variable
                type:
                  messageType === "TYPING_START"
                    ? "PARTNER_TYPING_START"
                    : "PARTNER_TYPING_END",
                payload: { userId: senderId },
              }),
            );
          }
        } else if (messageType === "MESSAGE_READ") {
          // This is a read receipt from a client
          const { messageId } = data.payload;
          const updatedMessage = await Message.findByIdAndUpdate(
            messageId,
            { status: "read" },
            { new: true },
          );

          if (updatedMessage) {
            // Notify the original sender that their message was read
            const senderSocket = clients.get(
              updatedMessage.senderId.toString(),
            );
            if (senderSocket && senderSocket.readyState === WebSocket.OPEN) {
              senderSocket.send(
                JSON.stringify({
                  type: "MESSAGE_READ",
                  payload: { messageId: updatedMessage._id, status: "read" },
                }),
              );
            }
          }
        } else {
          // This is a new chat message
          const { senderId, receiverId, text, _id: tempId } = data;

          // --- Streak Logic (unchanged) ---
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
            }
          }
          // --- End of Streak Logic ---

          const newMessage = new Message({
            conversationId,
            senderId,
            receiverId,
            text,
            status: "sent", // Default to 'sent'
          });
          await newMessage.save();

          // Create the payload that will be sent back to the sender for confirmation
          const confirmationPayload = {
            ...newMessage.toObject(),
            tempId: tempId, // Echo the client's temporary ID
          };

          const receiverSocket = clients.get(receiverId);
          if (receiverSocket && receiverSocket.readyState === WebSocket.OPEN) {
            // 1. Receiver is online, so message is delivered
            newMessage.status = "delivered";
            await newMessage.save();

            // 2. Send the message to the receiver
            receiverSocket.send(JSON.stringify(confirmationPayload));

            // 3. Notify the original sender that the message was delivered
            ws.send(
              JSON.stringify({
                type: "MESSAGE_DELIVERED",
                payload: { messageId: newMessage._id, status: "delivered" },
              }),
            );
          } else {
            // User is offline: Send a push notification
            try {
              const receiver = await User.findById(receiverId);
              if (receiver && receiver.fcmToken) {
                const fcmMessage = {
                  notification: {
                    title: `New message from ${sender.name}`,
                    body: newMessage.text,
                  },
                  token: receiver.fcmToken,
                  data: { messageId: newMessage._id.toString() },
                };
                await admin.messaging().send(fcmMessage);
              }
            } catch (fcmError) {
              console.error("Error sending FCM message:", fcmError);
            }
          }

          // Finally, send the message back to the sender to confirm it was handled
          // This allows the client to match the tempId with the final _id
          ws.send(JSON.stringify(confirmationPayload));
        }
      } catch (err) {
        console.error("Error processing message:", err);
      }
    });

    ws.on("close", async () => {
      try {
        const user = await User.findByIdAndUpdate(userId, {
          status: "Offline",
        });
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
