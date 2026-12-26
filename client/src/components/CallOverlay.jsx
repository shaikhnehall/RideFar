
import { useRef, useState } from "react";
import { useCallContext } from "../context/callContextState";
import "./CallOverlay.css";

function CallOverlay() {
  const audioRef = useRef(null);
  const [expandedCallId, setExpandedCallId] =
    useState(null);

  const {
    call,
    callStatus,
    isMuted,
    callError,
    remoteStreams,
    acceptCall,
    rejectCall,
    endCall,
    toggleMute,
    setRemoteAudioElement,
  } = useCallContext();

  if (!call) return null;

  const isIncoming = call.direction === "incoming";
  const isConnected = callStatus === "connected";
  const isRinging = callStatus === "incoming";
  const isConnecting = callStatus === "connecting";

  const callerName = call.callerName || "RideFar rider";
  const remoteStreamCount =
    Object.keys(remoteStreams).length;
  const audioCallIds = call.isGroup
    ? call.callIds
    : [call.callId];
  const primaryCallId = audioCallIds[0];

  const showIncomingControls = isIncoming && isRinging;
  const showMiniConnected =
    isConnected &&
    expandedCallId !== primaryCallId;

  const attachAudio = (callId) => (element) => {
    audioRef.current = element;
    setRemoteAudioElement(element, callId);
  };

  const handleAccept = async () => {
    try {
      await acceptCall();
    } catch (error) {
      console.error("Unable to accept call:", error);
    }
  };

  const handleReject = async () => {
    try {
      await rejectCall();
    } catch (error) {
      console.error("Unable to reject call:", error);
    }
  };

  const handleEnd = async () => {
    try {
      await endCall();
    } catch (error) {
      console.error("Unable to end call:", error);
    }
  };

  if (showMiniConnected) {
    return (
      <div className="call-overlay call-overlay-mini">
        <button
          type="button"
          className="call-mini"
          onClick={() =>
            setExpandedCallId(
              primaryCallId
            )
          }
        >
          <span className="call-status-dot" />
          <span>
            Call connected
          </span>
          <small>
            Tap to expand
          </small>
        </button>

        {audioCallIds.map((callId) => (
          <audio
            key={callId}
            ref={attachAudio(callId)}
            autoPlay
            playsInline
            muted={false}
            className="call-remote-audio"
          />
        ))}
      </div>
    );
  }

  return (
    <div className="call-overlay">
      <div
        className="call-card"
        data-stream-count={remoteStreamCount}
      >

        <div className="call-status-indicator">
          <span className="call-status-dot" />

          {isIncoming
            ? isConnected
              ? call.isGroupInvite
                ? `Group call with ${callerName}`
                : `On call with ${callerName}`
              : call.isGroupInvite
                ? `${callerName} started a group call`
                : `${callerName} is calling`
            : call.direction === "outgoing"
              ? "Calling..."
              : "Voice call"}
        </div>

        <div className="call-avatar">
          <span>{isIncoming ? "📞" : "🎙️"}</span>
        </div>

        <h2>
          {isConnected
            ? "Call connected"
            : showIncomingControls
              ? "Incoming call"
              : call.direction === "outgoing"
                ? call.isGroup
                  ? "Calling joined riders"
                  : "Calling rider"
                : "Connecting call..."}
        </h2>

        <p className="call-description">
          {isConnected
            ? "You are connected. Enjoy your conversation."
            : showIncomingControls
              ? `${callerName} wants to talk to you.`
              : isConnecting
                ? "Establishing your audio connection..."
                : callStatus === "ringing"
                  ? call.isGroup
                    ? "Waiting for joined riders to answer..."
                    : "Waiting for the rider to answer..."
                  : "Connecting your call..."}
        </p>

        {isConnected && (
          <div className="call-connected-label">
            Connected
          </div>
        )}

        {isConnecting && (
          <div className="call-connected-label">
            Connecting...
          </div>
        )}

        {callError && (
          <p className="call-error">
            {callError}
          </p>
        )}

        {audioCallIds.map((callId) => (
          <audio
            key={callId}
            ref={attachAudio(callId)}
            autoPlay
            playsInline
            muted={false}
            className="call-remote-audio"
          />
        ))}

        <div className="call-controls">

          {showIncomingControls ? (
            <>
              <button
                type="button"
                className="call-button call-reject"
                onClick={handleReject}
              >
                <span>✕</span>
                Reject
              </button>

              <button
                type="button"
                className="call-button call-accept"
                onClick={handleAccept}
              >
                <span>✓</span>
                Accept
              </button>
            </>
          ) : (
            <>
              {isConnected && (
                <button
                  type="button"
                  className={`call-button call-mute ${
                    isMuted ? "muted" : ""
                  }`}
                  onClick={toggleMute}
                >
                  <span>
                    {isMuted ? "🔇" : "🎙️"}
                  </span>
                  {isMuted ? "Unmute" : "Mute"}
                </button>
              )}

              <button
                type="button"
                className="call-button call-reject"
                onClick={handleEnd}
              >
                <span>✕</span>
                {call.isGroupInvite
                  ? "Leave group call"
                  : "End call"}
              </button>
            </>
          )}

        </div>

        {isConnected &&
          expandedCallId ===
            primaryCallId && (
            <button
              type="button"
              className="call-minimize"
              onClick={() =>
                setExpandedCallId(
                  null
                )
              }
            >
              Minimize
            </button>
          )}
      </div>
    </div>
  );
}

export default CallOverlay;
