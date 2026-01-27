const WebSocket = require("ws");
const url = require("url");
const Message = require("../models/Message");
const User = require("../models/User"); // 1. Import the User model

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

  // This maps a user's ID to their live WebSocket connection

  // 2. Make the connection handler async to await database calls
  wss.on("connection", async (ws, req) => {
    const parameters = new url.URL(req.url, `http://${req.headers.host}`)
      .searchParams;
    const userId = parameters.get("userId");

    if (!userId) {
      return ws.terminate();
    }

    clients.set(userId, ws);
    console.log(`Client connected with userId: ${userId}`);

    // 3. Set user status to 'Online' when they connect
    try {
      const user = await User.findByIdAndUpdate(
        userId,
        { status: "Online" },
        { new: true },
      );
      await User.findByIdAndUpdate(userId, { status: "Online" });
      console.log(`User ${userId} status updated to Online.`);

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
        const { senderId, receiverId, text } = data;

        // --- 4. Streak Calculation Logic ---
        const conversationId = [senderId, receiverId].sort().join("_");
        const sender = await User.findById(senderId);

        // Only calculate streaks for users who are partners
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

            // Check if the last message was NOT sent on the same day as the new one
            const isSameDay =
              lastMessageDate.getFullYear() === now.getFullYear() &&
              lastMessageDate.getMonth() === now.getMonth() &&
              lastMessageDate.getDate() === now.getDate();

            if (!isSameDay) {
              const yesterday = new Date();
              yesterday.setDate(now.getDate() - 1);

              // Check if the last message was sent yesterday
              const isConsecutiveDay =
                lastMessageDate.getFullYear() === yesterday.getFullYear() &&
                lastMessageDate.getMonth() === yesterday.getMonth() &&
                lastMessageDate.getDate() === yesterday.getDate();

              if (isConsecutiveDay) {
                currentStreak++; // It's a new day and it's consecutive, so increment
              } else {
                currentStreak = 1; // The streak was broken, so reset to 1
              }
            }
          } else {
            currentStreak = 1; // This is the first message between the partners
          }

          // If the streak changed, update it for both users in the database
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
        // --- End of Streak Logic ---

        const newMessage = new Message({
          conversationId,
          senderId,
          receiverId,
          text,
        });
        await newMessage.save();

        // Relay the saved message to the receiver and back to the sender
        const receiverSocket = clients.get(receiverId);
        if (receiverSocket && receiverSocket.readyState === WebSocket.OPEN) {
          // User is ONLINE: Send via WebSocket
          receiverSocket.send(JSON.stringify(newMessage));
        } else {
          // User is OFFLINE: Send a push notification via FCM
          console.log(
            `User ${receiverId} is offline. Sending FCM notification.`,
          );
          try {
            const receiver = await User.findById(receiverId);
            if (receiver && receiver.fcmToken) {
              const message = {
                notification: {
                  title: `New message from ${sender.name}`,
                  body: newMessage.text,
                },
                token: receiver.fcmToken,
                data: {
                  messageId: newMessage._id.toString(),
                },
              };
              admin
                .messaging()
                .send(message)
                .then((response) => {
                  console.log("Successfully sent FCM notification:", response);
                })
                .catch((error) => {
                  console.error("Error sending FCM notification:", error);
                });
            }
          } catch (fcmError) {
            console.error("Error sending FCM message:", fcmError);
          }
        }

        // Finally, send the message back to the original sender to confirm it was handled
        ws.send(JSON.stringify(newMessage));
      } catch (err) {
        console.error("Error processing message:", err);
      }
    });

    // 5. Make the close handler async
    ws.on("close", async () => {
      // Set user status back to 'Offline'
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
        await User.findByIdAndUpdate(userId, { status: "Offline" });
        console.log(`User ${userId} status updated to Offline.`);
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
