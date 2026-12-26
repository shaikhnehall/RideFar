
const crypto = require("crypto");

// Active calls are stored in memory.
// This is suitable for the initial single-server MVP.

const activeCalls = new Map();
const userCalls = new Map();

const RING_TIMEOUT_MS = 30 * 1000;

// Normalize IDs so numeric and string IDs are compared consistently.
function normalizeUserId(userId) {
  if (userId === undefined || userId === null) {
    throw new Error("Invalid user ID");
  }

  const id = String(userId).trim();

  if (!id) {
    throw new Error("Invalid user ID");
  }

  return id;
}

// Check whether a user is already participating in a call.
function getUserCall(userId) {
  const id = normalizeUserId(userId);
  const callIds = userCalls.get(id);

  if (!callIds) return null;

  const callId = callIds.values().next().value;

  if (!callId) return null;

  const call = activeCalls.get(callId);

  if (!call) {
    userCalls.delete(id);
    return null;
  }

  return call;
}

// Create a new outgoing call.
function createCall(
  callerId,
  receiverId,
  allowCallerMultiple = false
) {
  const caller = normalizeUserId(callerId);
  const receiver = normalizeUserId(receiverId);

  if (caller === receiver) {
    throw new Error("You cannot call yourself");
  }

  if (
    getUserCall(caller) &&
    !allowCallerMultiple
  ) {
    throw new Error("You are already in a call");
  }

  if (getUserCall(receiver)) {
    throw new Error("Receiver is busy");
  }

  const callId = crypto.randomUUID();
  const now = Date.now();

  const call = {
    callId,
    callerId: caller,
    receiverId: receiver,

    status: "ringing",

    createdAt: now,
    acceptedAt: null,
    endedAt: null,

    timeout: null,
  };

  activeCalls.set(callId, call);

  if (!userCalls.has(caller)) {
    userCalls.set(caller, new Set());
  }

  userCalls.get(caller).add(callId);

  if (!userCalls.has(receiver)) {
    userCalls.set(receiver, new Set());
  }

  userCalls.get(receiver).add(callId);

  return call;
}

// Retrieve a call by ID.
function getCall(callId) {
  if (!callId) return null;

  return activeCalls.get(String(callId)) || null;
}

// Verify that a user belongs to a particular call.
function isParticipant(callId, userId) {
  const call = getCall(callId);

  if (!call) return false;

  const id = normalizeUserId(userId);

  return (
    call.callerId === id ||
    call.receiverId === id
  );
}

// Verify that a user is the caller.
function isCaller(callId, userId) {
  const call = getCall(callId);

  if (!call) return false;

  return call.callerId === normalizeUserId(userId);
}

// Verify that a user is the receiver.
function isReceiver(callId, userId) {
  const call = getCall(callId);

  if (!call) return false;

  return call.receiverId === normalizeUserId(userId);
}

// Accept an incoming call.
function acceptCall(callId, userId) {
  const call = getCall(callId);

  if (!call) {
    throw new Error("Call not found");
  }

  if (!isReceiver(callId, userId)) {
    throw new Error("Only the receiver can accept this call");
  }

  if (call.status !== "ringing") {
    throw new Error("This call is no longer ringing");
  }

  call.status = "accepted";
  call.acceptedAt = Date.now();

  clearCallTimeout(call);

  return call;
}

// Reject an incoming call.
function rejectCall(callId, userId) {
  const call = getCall(callId);

  if (!call) {
    throw new Error("Call not found");
  }

  if (!isReceiver(callId, userId)) {
    throw new Error("Only the receiver can reject this call");
  }

  if (call.status !== "ringing") {
    throw new Error("This call is no longer ringing");
  }

  return endCall(callId, "rejected");
}

// Update call status.
function updateCallStatus(callId, status) {
  const call = getCall(callId);

  if (!call) {
    throw new Error("Call not found");
  }

  const allowedStatuses = [
    "ringing",
    "accepted",
  ];

  if (!allowedStatuses.includes(status)) {
    throw new Error("Invalid call status");
  }

  call.status = status;

  return call;
}

// Set a timeout for unanswered calls.
function setCallTimeout(callId, callback) {
  const call = getCall(callId);

  if (!call) return null;

  clearCallTimeout(call);

  call.timeout = setTimeout(() => {
    const currentCall = getCall(callId);

    if (
      currentCall &&
      currentCall.status === "ringing"
    ) {
      callback(currentCall);
    }
  }, RING_TIMEOUT_MS);

  return call.timeout;
}

// Clear the unanswered-call timeout.
function clearCallTimeout(call) {
  if (call?.timeout) {
    clearTimeout(call.timeout);
    call.timeout = null;
  }
}

// End and remove a call.
function endCall(callId, reason = "ended") {
  const call = getCall(callId);

  if (!call) return null;

  clearCallTimeout(call);

  call.status = reason;
  call.endedAt = Date.now();

  activeCalls.delete(call.callId);

  const callerCallIds =
    userCalls.get(call.callerId);

  if (callerCallIds) {
    callerCallIds.delete(call.callId);

    if (callerCallIds.size === 0) {
      userCalls.delete(call.callerId);
    }
  }

  const receiverCallIds =
    userCalls.get(call.receiverId);

  if (receiverCallIds) {
    receiverCallIds.delete(call.callId);

    if (receiverCallIds.size === 0) {
      userCalls.delete(call.receiverId);
    }
  }

  return call;
}

// End whichever call a user is participating in.
function endUserCall(userId, reason = "ended") {
  const call = getUserCall(userId);

  if (!call) return null;

  return endCall(call.callId, reason);
}

// Public service API.
module.exports = {
  createCall,
  getCall,
  getUserCall,
  isParticipant,
  isCaller,
  isReceiver,
  acceptCall,
  rejectCall,
  updateCallStatus,
  setCallTimeout,
  clearCallTimeout,
  endCall,
  endUserCall,
};
