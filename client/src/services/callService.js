
import socket from "./socket";

class CallService {
  constructor() {
    this.peerConnections = new Map();
    this.localStream = null;
    this.remoteAudios = new Map();
    this.remoteStreams = new Map();
    this.callId = null;
    this.pendingCandidates = new Map();
    this.playPromises = new Map();
    this.groupMixers = new Map();
    this.groupAudioContext = null;
    this.groupSources = new Map();
    this.onRemoteStream = null;
    this.onConnectionStateChange = null;

    this.iceServers = {
      iceServers: [
        {
          urls: "stun:stun.l.google.com:19302",
        },
        {
          urls: "stun:stun1.l.google.com:19302",
        },
      ],
    };
  }

  async playRemoteAudio(callId) {
    if (
      !this.remoteAudios.has(callId) ||
      !this.remoteStreams.has(callId)
    ) {
      return;
    }

    const remoteAudio =
      this.remoteAudios.get(callId);
    const remoteStream =
      this.remoteStreams.get(callId);

    if (
      remoteAudio.srcObject !== remoteStream
    ) {
      remoteAudio.srcObject = remoteStream;
    }

    remoteAudio.muted = false;
    remoteAudio.volume = 1;

    if (
      this.playPromises.has(callId) ||
      (
        remoteAudio.srcObject === remoteStream &&
        !remoteAudio.paused
      )
    ) {
      return;
    }

    try {
      const playPromise =
        remoteAudio.play();

      this.playPromises.set(
        callId,
        playPromise
      );

      await playPromise;
    } catch (error) {
      if (
        error.name !== "AbortError"
      ) {
        console.warn(
          "Remote audio autoplay was blocked:",
          error
        );
      }
    } finally {
      this.playPromises.delete(callId);
    }
  }

  // Request microphone permission and access
  async getMicrophone() {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error(
        "Microphone access is unavailable. Use HTTPS or localhost."
      );
    }

    this.localStream =
      await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });

    return this.localStream;
  }

  // Create WebRTC peer connection
  async createPeerConnection(
    callId,
    useGroupMixer = false
  ) {
    this.callId = callId;

    if (this.peerConnections.has(callId)) {
      this.peerConnections.get(callId).close();
    }

    this.pendingCandidates.set(callId, []);

    const peer = new RTCPeerConnection(
      this.iceServers
    );

    this.peerConnections.set(callId, peer);

    // Add local microphone tracks
    if (useGroupMixer) {
      const mixer =
        await this.createGroupMixer(callId);

      mixer.stream.getTracks().forEach((track) => {
        peer.addTrack(track, mixer.stream);
      });
    } else if (this.localStream) {
      this.localStream
        .getTracks()
        .forEach((track) => {
          peer.addTrack(
            track,
            this.localStream
          );
        });
    }

    // Send ICE candidates to the other rider
    peer.onicecandidate = (event) => {
      if (event.candidate) {
        socket.emit("call:ice-candidate", {
          callId,
          candidate: event.candidate,
        });
      }
    };

    // Receive remote audio
    peer.ontrack = (event) => {
      const remoteStream =
        event.streams?.[0] ||
        (event.track
          ? new MediaStream([
              event.track,
            ])
          : null);

      if (remoteStream) {
        this.remoteStreams.set(
          callId,
          remoteStream
        );

        this.addRemoteStreamToMixers(
          callId,
          remoteStream
        );
        this.playRemoteAudio(callId);
        this.onRemoteStream?.(
          callId,
          remoteStream
        );
      }
    };

    // Monitor connection
    peer.onconnectionstatechange = () => {
      this.onConnectionStateChange?.(
        callId,
        peer.connectionState
      );

      console.log(
        "WebRTC connection:",
        peer.connectionState
      );
    };

    peer.oniceconnectionstatechange = () => {
      console.log(
        "ICE connection:",
        peer.iceConnectionState
      );
    };

    return peer;
  }

  // Start outgoing call offer
  async createOffer(callId, isGroup = false) {
    const peer =
      await this.createPeerConnection(
        callId,
        isGroup
      );

    const offer = await peer.createOffer();

    await peer.setLocalDescription(offer);

    socket.emit("call:offer", {
      callId,
      offer,
    });
  }

  // Receive offer and generate answer
  async receiveOffer(callId, offer) {
    const peer =
      await this.createPeerConnection(callId);

    await peer.setRemoteDescription(
      new RTCSessionDescription(offer)
    );

    await this.flushPendingCandidates(callId);

    const answer = await peer.createAnswer();

    await peer.setLocalDescription(answer);

    socket.emit("call:answer", {
      callId,
      answer,
    });
  }

  async createGroupMixer(callId) {
    if (this.groupMixers.has(callId)) {
      return this.groupMixers.get(callId);
    }

    await this.prepareGroupAudio();

    const destination =
      this.groupAudioContext.createMediaStreamDestination();
    const mixer = {
      destination,
      stream: destination.stream,
    };

    this.groupMixers.set(callId, mixer);

    if (this.localStream) {
      const localSource =
        this.groupAudioContext.createMediaStreamSource(
          this.localStream
        );

      localSource.connect(destination);
    }

    this.remoteStreams.forEach(
      (remoteStream, sourceCallId) => {
        if (sourceCallId !== callId) {
          this.connectRemoteStreamToMixer(
            sourceCallId,
            remoteStream,
            mixer
          );
        }
      }
    );

    return mixer;
  }

  async prepareGroupAudio() {
    if (!this.groupAudioContext) {
      const AudioContextClass =
        window.AudioContext ||
        window.webkitAudioContext;

      if (!AudioContextClass) {
        throw new Error(
          "Audio mixing is unavailable."
        );
      }

      this.groupAudioContext =
        new AudioContextClass();
    }

    if (
      this.groupAudioContext.state === "suspended"
    ) {
      await this.groupAudioContext.resume();
    }
  }

  connectRemoteStreamToMixer(
    sourceCallId,
    remoteStream,
    mixer
  ) {
    if (!this.groupAudioContext) return;

    let source =
      this.groupSources.get(sourceCallId);

    if (!source) {
      source =
        this.groupAudioContext
          .createMediaStreamSource(
            remoteStream
          );
      this.groupSources.set(
        sourceCallId,
        source
      );
    }

    source.connect(mixer.destination);
  }

  addRemoteStreamToMixers(
    sourceCallId,
    remoteStream
  ) {
    this.groupMixers.forEach(
      (mixer, mixerCallId) => {
        if (mixerCallId !== sourceCallId) {
          this.connectRemoteStreamToMixer(
            sourceCallId,
            remoteStream,
            mixer
          );
        }
      }
    );
  }

  // Receive answer from other rider
  async receiveAnswer(callId, answer) {
    const peer = this.peerConnections.get(callId);

    if (!peer) {
      throw new Error(
        "Peer connection has not been created."
      );
    }

    await peer.setRemoteDescription(
      new RTCSessionDescription(answer)
    );

    await this.flushPendingCandidates(callId);
  }

  // Receive ICE candidate
  async addIceCandidate(callId, candidate) {
    if (!candidate) return;

    if (
      !this.peerConnections.has(callId) ||
      !this.peerConnections.get(callId)
        .remoteDescription
    ) {
      const pending =
        this.pendingCandidates.get(callId) || [];

      pending.push(candidate);
      this.pendingCandidates.set(callId, pending);
      return;
    }

    try {
      await this.peerConnections
        .get(callId)
        .addIceCandidate(
        new RTCIceCandidate(candidate)
      );
    } catch (error) {
      console.error(
        "Unable to add ICE candidate:",
        error
      );
    }
  }

  // Process candidates received early
  async flushPendingCandidates(callId) {
    const peer = this.peerConnections.get(callId);

    if (
      !peer ||
      !peer.remoteDescription
    ) {
      return;
    }

    const candidates = [
      ...(this.pendingCandidates.get(callId) || []),
    ];

    this.pendingCandidates.delete(callId);

    for (const candidate of candidates) {
      try {
        await peer.addIceCandidate(
          new RTCIceCandidate(candidate)
        );
      } catch (error) {
        console.error(
          "Unable to process queued ICE candidate:",
          error
        );
      }
    }
  }

  // Connect remote audio element
  setAudioElement(element, callId) {
    if (!callId) return;

    if (!element) {
      this.remoteAudios.delete(callId);
      return;
    }

    this.remoteAudios.set(callId, element);

    if (element) {
      this.playRemoteAudio(callId);
    }
  }

  // Mute or unmute microphone
  toggleMute(muted) {
    if (!this.localStream) return;

    this.localStream
      .getAudioTracks()
      .forEach((track) => {
        track.enabled = !muted;
      });
  }

  // Release microphone and connection
  cleanup(callId) {
    if (callId) {
      const peer = this.peerConnections.get(callId);

      if (peer) {
        peer.ontrack = null;
        peer.onicecandidate = null;
        peer.onconnectionstatechange = null;
        peer.close();
      }

      const remoteAudio =
        this.remoteAudios.get(callId);

      if (remoteAudio) {
        remoteAudio.pause();
        remoteAudio.srcObject = null;
      }

      this.peerConnections.delete(callId);
      this.remoteAudios.delete(callId);
      this.remoteStreams.delete(callId);
      this.pendingCandidates.delete(callId);
      this.playPromises.delete(callId);

      const mixer =
        this.groupMixers.get(callId);

      if (mixer) {
        this.groupSources.forEach((source) => {
          try {
            source.disconnect(mixer.destination);
          } catch (error) {
            if (
              error.name !==
              "InvalidAccessError"
            ) {
              throw error;
            }
          }
        });
        this.groupMixers.delete(callId);
      }

      const source =
        this.groupSources.get(callId);

      if (source) {
        try {
          source.disconnect();
        } catch (error) {
          if (
            error.name !==
            "InvalidAccessError"
          ) {
            throw error;
          }
        }
        this.groupSources.delete(callId);
      }

      return;
    }

    if (this.localStream) {
      this.localStream
        .getTracks()
        .forEach((track) => {
          track.stop();
        });
    }

    this.peerConnections.forEach((peer) => {
      peer.ontrack = null;
      peer.onicecandidate = null;
      peer.onconnectionstatechange = null;
      peer.close();
    });

    this.remoteAudios.forEach((remoteAudio) => {
      if (remoteAudio) {
        remoteAudio.pause();
        remoteAudio.srcObject = null;
      }
    });

    this.peerConnections.clear();
    this.remoteAudios.clear();
    this.remoteStreams.clear();
    this.localStream = null;
    this.callId = null;
    this.pendingCandidates.clear();
    this.playPromises.clear();
    this.groupMixers.clear();
    this.groupSources.clear();

    if (this.groupAudioContext) {
      this.groupAudioContext.close().catch(
        (error) => {
          console.warn(
            "Unable to close group audio context:",
            error
          );
        }
      );
      this.groupAudioContext = null;
    }
  }
}

const callService = new CallService();

export default callService;
