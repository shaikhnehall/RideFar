
import { useCallback, useEffect, useRef, useState } from "react";

import socket from "../services/socket";
import callService from "../services/callService";

const canUseVibration = () =>
  typeof navigator !== "undefined" &&
  typeof navigator.vibrate === "function" &&
  navigator.userActivation?.hasBeenActive === true;

const waitForSocketConnection =
  () => {
    if (
      socket.connected
    ) {
      return Promise.resolve();
    }

    return new Promise(
      (resolve, reject) => {
        const timeout =
          setTimeout(
            () => {
              socket.off(
                "connect",
                handleConnect
              );
              socket.off(
                "connect_error",
                handleError
              );
              reject(
                new Error(
                  "Unable to connect to RideFar."
                )
              );
            },
            10000
          );

        const handleConnect =
          () => {
            clearTimeout(
              timeout
            );
            socket.off(
              "connect_error",
              handleError
            );
            resolve();
          };

        const handleError =
          (error) => {
            clearTimeout(
              timeout
            );
            socket.off(
              "connect",
              handleConnect
            );
            reject(
              error
            );
          };

        socket.once(
          "connect",
          handleConnect
        );
        socket.once(
          "connect_error",
          handleError
        );
        socket.connect();
      }
    );
  };

export default function useCall() {
  const [call, setCall] = useState(null);
  const [callStatus, setCallStatus] = useState("idle");
  const [isMuted, setIsMuted] = useState(false);
  const [callError, setCallError] = useState("");
  const [remoteStreams, setRemoteStreams] =
    useState({});

  const mountedRef = useRef(false);
  const callRef = useRef(null);

  // Incoming ringtone and vibration references
  const audioContextRef = useRef(null);
  const ringIntervalRef = useRef(null);
  const vibrationIntervalRef = useRef(null);

  // ==========================================================
  // STOP INCOMING RINGTONE AND VIBRATION
  // ==========================================================

  const stopIncomingAlert = useCallback(() => {
    if (ringIntervalRef.current) {
      clearInterval(ringIntervalRef.current);
      ringIntervalRef.current = null;
    }

    if (vibrationIntervalRef.current) {
      clearInterval(vibrationIntervalRef.current);
      vibrationIntervalRef.current = null;
    }

    // Stop device vibration
    if (
      canUseVibration()
    ) {
      navigator.vibrate(0);
    }

    // Close ringtone audio context
    if (audioContextRef.current) {
      const context = audioContextRef.current;
      audioContextRef.current = null;

      if (context.state !== "closed") {
        context.close().catch((error) => {
          console.warn("Unable to close ringtone audio:", error);
        });
      }
    }
  }, []);

  // ==========================================================
  // PLAY RINGTONE
  // ==========================================================

  const startIncomingAlert = useCallback(async () => {
    // Prevent multiple simultaneous ringtones
    stopIncomingAlert();

    // Create browser audio context
    const AudioContextClass =
      window.AudioContext || window.webkitAudioContext;

    if (AudioContextClass) {
      try {
        const audioContext = new AudioContextClass();

        audioContextRef.current = audioContext;

        await audioContext.resume();

        if (audioContextRef.current !== audioContext) {
          return;
        }

        // Play two short ringtone tones
        const playRingtone = () => {
          if (
            audioContext.state === "closed" ||
            audioContextRef.current !== audioContext
          ) {
            return;
          }

          const playTone = (frequency, delay) => {
            const oscillator = audioContext.createOscillator();
            const gain = audioContext.createGain();

            const startTime =
              audioContext.currentTime + delay;

            oscillator.type = "sine";
            oscillator.frequency.setValueAtTime(
              frequency,
              startTime
            );

            gain.gain.setValueAtTime(0.0001, startTime);
            gain.gain.linearRampToValueAtTime(
              0.15,
              startTime + 0.04
            );
            gain.gain.setValueAtTime(
              0.15,
              startTime + 0.18
            );
            gain.gain.linearRampToValueAtTime(
              0.0001,
              startTime + 0.25
            );

            oscillator.connect(gain);
            gain.connect(audioContext.destination);

            oscillator.start(startTime);
            oscillator.stop(startTime + 0.26);

            oscillator.onended = () => {
              oscillator.disconnect();
              gain.disconnect();
            };
          };

          playTone(440, 0);
          playTone(520, 0.35);
        };

        // Start immediately
        playRingtone();

        // Repeat ringtone
        ringIntervalRef.current = setInterval(
          playRingtone,
          1800
        );
      } catch (error) {
        console.warn(
          "Incoming ringtone could not play:",
          error
        );
      }
    }

    // ========================================================
    // REPEATING VIBRATION
    // ========================================================

    if (
      canUseVibration()
    ) {
      try {
        const vibratePhone = () => {
          navigator.vibrate([500, 300, 500, 700]);
        };

        // Vibrate immediately
        vibratePhone();

        // Repeat vibration while ringing
        vibrationIntervalRef.current = setInterval(
          vibratePhone,
          2100
        );
      } catch (error) {
        console.warn(
          "Incoming call vibration is unavailable:",
          error
        );
      }
    }
  }, [stopIncomingAlert]);

  // ==========================================================
  // UPDATE CALL
  // ==========================================================

  const updateCall = useCallback((nextCall) => {
    callRef.current = nextCall;
    setCall(nextCall);
  }, []);

  // ==========================================================
  // CLEANUP CALL
  // ==========================================================

  const cleanupCall = useCallback(() => {
    stopIncomingAlert();

    callService.cleanup();

    callRef.current = null;
    setCall(null);
    setCallStatus("idle");
    setIsMuted(false);
    setRemoteStreams({});
  }, [stopIncomingAlert]);

  const disconnectCall = useCallback(
    (callId) => {
      const currentCall = callRef.current;

      if (!currentCall) return;

      if (callId) {
        socket.emit("call:end", { callId });
        callService.cleanup(callId);
        setRemoteStreams((current) => {
          const next = { ...current };
          delete next[callId];
          return next;
        });

        if (currentCall.isGroup) {
          const remainingCallIds =
            currentCall.callIds.filter(
              (activeCallId) =>
                activeCallId !== callId
            );
          const remainingParticipants =
            (currentCall.participants || []).filter(
              (participant) =>
                participant.callId !== callId
            );

          if (remainingCallIds.length === 0) {
            cleanupCall();
          } else {
            updateCall({
              ...currentCall,
              callIds: remainingCallIds,
              participants:
                remainingParticipants,
            });
          }
        } else {
          cleanupCall();
        }

        return;
      }

      const callIds = currentCall.isGroup
        ? currentCall.callIds
        : [currentCall.callId];

      callIds.forEach((activeCallId) => {
        socket.emit("call:end", {
          callId: activeCallId,
        });
      });

      cleanupCall();
    },
    [cleanupCall, updateCall]
  );

  // ==========================================================
  // START OUTGOING CALL
  // ==========================================================

  const startCall = useCallback(async (receiverId) => {
    try {
      setCallError("");

      if (callRef.current) {
        throw new Error("You already have an active call.");
      }

      if (!receiverId) {
        throw new Error("Receiver ID is missing.");
      }

      setCallStatus("connecting");

      await waitForSocketConnection();

      await callService.getMicrophone();

      const response = await new Promise((resolve) => {
        socket.emit(
          "call:invite",
          { receiverId: String(receiverId) },
          resolve
        );
      });

      if (!response?.success) {
        throw new Error(
          response?.message || "Unable to start call."
        );
      }

      updateCall({
        callId: response.callId,
        direction: "outgoing",
        receiverId: String(receiverId),
      });

      setCallStatus("ringing");

      return response.callId;
    } catch (error) {
      callService.cleanup();
      setCallStatus("idle");
      setCallError(error.message || "Unable to start call.");

      throw error;
    }
  }, [updateCall]);

  // ==========================================================
  // START GROUP CALL
  // ==========================================================

  const startGroupCall = useCallback(async (receiverEntries) => {
    try {
      setCallError("");

      if (callRef.current) {
        throw new Error("You already have an active call.");
      }

      const normalizedEntries =
        (receiverEntries || [])
          .map((entry) =>
            typeof entry === "object"
              ? entry
              : { receiverId: entry }
          )
          .filter((entry) =>
            String(entry?.receiverId || "").trim()
          );
      const uniqueReceiverIds = [
        ...new Set(
          normalizedEntries.map((entry) =>
            String(entry.receiverId).trim()
          )
        ),
      ];
      if (uniqueReceiverIds.length === 0) {
        throw new Error("No joined riders are available.");
      }

      setCallStatus("connecting");

      await waitForSocketConnection();
      await callService.getMicrophone();
      await callService.prepareGroupAudio();

      const response = await new Promise((resolve) => {
        socket.emit(
          "call:group-invite",
          { receiverIds: uniqueReceiverIds },
          resolve
        );
      });

      if (!response?.success) {
        throw new Error(
          response?.message ||
            "Unable to start group call."
        );
      }

      const callIds = response.callIds || [];
      if (callIds.length === 0) {
        throw new Error(
          "No joined rider could be called."
        );
      }

      updateCall({
        callIds,
        direction: "outgoing",
        isGroup: true,
        receiverIds: uniqueReceiverIds,
      });

      setCallStatus("ringing");

      return callIds;
    } catch (error) {
      callService.cleanup();
      setCallStatus("idle");
      setCallError(
        error.message || "Unable to start group call."
      );

      throw error;
    }
  }, [updateCall]);

  // ==========================================================
  // ACCEPT INCOMING CALL
  // ==========================================================

  const acceptCall = useCallback(async () => {
    try {
      const currentCall = callRef.current;

      if (!currentCall || currentCall.direction !== "incoming") {
        throw new Error("No incoming call to accept.");
      }

      // Stop ringtone and vibration immediately
      stopIncomingAlert();

      setCallError("");
      setCallStatus("connecting");

      await callService.getMicrophone();

      const response = await new Promise((resolve) => {
        socket.emit(
          "call:accept",
          { callId: currentCall.callId },
          resolve
        );
      });

      if (!response?.success) {
        throw new Error(
          response?.message || "Unable to accept call."
        );
      }

      setCallStatus("connecting");
    } catch (error) {
      callService.cleanup();
      setCallError(error.message || "Unable to accept call.");
      cleanupCall();
      throw error;
    }
  }, [cleanupCall, stopIncomingAlert]);

  // ==========================================================
  // REJECT INCOMING CALL
  // ==========================================================

  const rejectCall = useCallback(() => {
    const currentCall = callRef.current;

    if (!currentCall) return;

    stopIncomingAlert();

    socket.emit("call:reject", {
      callId: currentCall.callId,
    });

    cleanupCall();
  }, [cleanupCall, stopIncomingAlert]);

  // ==========================================================
  // END CALL
  // ==========================================================

  const endCall = useCallback(
    (callId) => {
      disconnectCall(callId);
    },
    [disconnectCall]
  );

  // ==========================================================
  // MUTE / UNMUTE
  // ==========================================================

  const toggleMute = useCallback(() => {
    const nextMuted = !isMuted;

    callService.toggleMute(nextMuted);
    setIsMuted(nextMuted);
  }, [isMuted]);

  // ==========================================================
  // REMOTE AUDIO ELEMENT
  // ==========================================================

  const setRemoteAudioElement = useCallback(
    (element, callId) => {
      callService.setAudioElement(
        element,
        callId
      );
    },
    []
  );

  // ==========================================================
  // SOCKET EVENTS
  // ==========================================================

  useEffect(() => {
    mountedRef.current = true;

    // --------------------------------------------------------
    // INCOMING CALL
    // --------------------------------------------------------

    const handleIncomingCall = (data) => {
      if (!data?.callId) return;

      // Reject another call if already busy
      if (callRef.current) {
        socket.emit("call:reject", {
          callId: data.callId,
        });
        return;
      }

      updateCall({
        callId: data.callId,
        direction: "incoming",
        callerId: data.callerId,
        callerName: data.callerName || "RideFar rider",
        isGroupInvite: Boolean(data.isGroup),
      });

      setCallStatus("incoming");
      setCallError("");

      // Start ringtone and vibration
      startIncomingAlert();
    };

    // --------------------------------------------------------
    // CALL ACCEPTED BY RECEIVER
    // --------------------------------------------------------

    const handleCallAccepted = async (data) => {
      const currentCall = callRef.current;

      if (
        !currentCall ||
        currentCall.direction !== "outgoing"
      ) {
        return;
      }

      const isCurrentCall =
        currentCall.isGroup
          ? currentCall.callIds.includes(
              data?.callId
            )
          : currentCall.callId === data?.callId;

      if (!isCurrentCall) return;

      try {
        setCallStatus("connecting");

        await callService.createOffer(
          data.callId,
          currentCall.isGroup
        );
      } catch (error) {
        setCallError(error.message || "Unable to connect call.");
        endCall();
      }
    };

    // --------------------------------------------------------
    // RECEIVE WEBRTC OFFER
    // --------------------------------------------------------

    const handleOffer = async (data) => {
      const currentCall = callRef.current;

      if (
        !currentCall ||
        currentCall.callId !== data?.callId ||
        currentCall.direction !== "incoming"
      ) {
        return;
      }

      try {
        await callService.receiveOffer(
          data.callId,
          data.offer
        );

        setCallStatus("connected");
      } catch (error) {
        setCallError(error.message || "Unable to establish audio.");
        endCall();
      }
    };

    // --------------------------------------------------------
    // RECEIVE WEBRTC ANSWER
    // --------------------------------------------------------

    const handleAnswer = async (data) => {
      const currentCall = callRef.current;

      if (
        !currentCall ||
        (
          currentCall.isGroup
            ? !currentCall.callIds.includes(
                data?.callId
              )
            : currentCall.callId !== data?.callId
        )
      ) {
        return;
      }

      try {
        await callService.receiveAnswer(
          data.callId,
          data.answer
        );
        setCallStatus("connected");
      } catch (error) {
        setCallError(error.message || "Unable to connect audio.");
        endCall();
      }
    };

    // --------------------------------------------------------
    // ICE CANDIDATE
    // --------------------------------------------------------

    const handleIceCandidate = async (data) => {
      const currentCall = callRef.current;

      if (
        !currentCall ||
        (
          currentCall.isGroup
            ? !currentCall.callIds.includes(
                data?.callId
              )
            : currentCall.callId !== data?.callId
        )
      ) {
        return;
      }

      await callService.addIceCandidate(
        data.callId,
        data.candidate
      );
    };

    // --------------------------------------------------------
    // CALL ENDED
    // --------------------------------------------------------

    const handleCallEnded = (data) => {
      const currentCall = callRef.current;

      if (
        !currentCall ||
        (
          currentCall.isGroup
            ? !currentCall.callIds.includes(
                data?.callId
              )
            : currentCall.callId !== data?.callId
        )
      ) {
        return;
      }

      if (data.reason === "missed") {
        setCallError("The call was not answered.");
      } else if (data.reason === "rejected") {
        setCallError("The call was rejected.");
      } else if (data.reason === "disconnected") {
        setCallError("The other rider disconnected.");
      }

      disconnectCall(data?.callId);
    };

    // --------------------------------------------------------
    // RIDER UNAVAILABLE
    // --------------------------------------------------------

    const handleUnavailable = () => {
      setCallError("This rider is currently unavailable.");
      cleanupCall();
    };

    // --------------------------------------------------------
    // WEBRTC CONNECTION STATE
    // --------------------------------------------------------

    const handleConnectionState = (
      callId,
      state
    ) => {
      if (state === "connected") {
        setCallStatus("connected");
      }

      if (state === "failed" || state === "closed") {
        if (callRef.current) {
          setCallError("Audio connection was lost.");
          disconnectCall(callId);
        }
      }
    };

    const handleRemoteStream = (
      callId,
      stream
    ) => {
      setRemoteStreams((current) => ({
        ...current,
        [callId]: stream,
      }));
    };

    // Register socket listeners
    socket.on("call:incoming", handleIncomingCall);
    socket.on("call:accepted", handleCallAccepted);
    socket.on("call:offer", handleOffer);
    socket.on("call:answer", handleAnswer);
    socket.on("call:ice-candidate", handleIceCandidate);
    socket.on("call:ended", handleCallEnded);
    socket.on("call:unavailable", handleUnavailable);

    callService.onConnectionStateChange =
      handleConnectionState;
    callService.onRemoteStream =
      handleRemoteStream;

    return () => {
      mountedRef.current = false;

      stopIncomingAlert();

      socket.off("call:incoming", handleIncomingCall);
      socket.off("call:accepted", handleCallAccepted);
      socket.off("call:offer", handleOffer);
      socket.off("call:answer", handleAnswer);
      socket.off("call:ice-candidate", handleIceCandidate);
      socket.off("call:ended", handleCallEnded);
      socket.off("call:unavailable", handleUnavailable);

      callService.onConnectionStateChange = null;
      callService.onRemoteStream = null;
    };
  }, [
    cleanupCall,
    disconnectCall,
    endCall,
    updateCall,
    startIncomingAlert,
    stopIncomingAlert,
  ]);

  return {
    call,
    callStatus,
    isMuted,
    callError,
    remoteStreams,
    startCall,
    startGroupCall,
    acceptCall,
    rejectCall,
    endCall,
    toggleMute,
    setRemoteAudioElement,
  };
}
