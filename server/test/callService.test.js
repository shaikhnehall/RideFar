const test = require("node:test");
const assert = require("node:assert/strict");

const callService =
  require("../src/services/callService");

test(
  "creates and accepts an authenticated call",
  () => {
    const call =
      callService.createCall(
        "caller-user",
        "receiver-user"
      );

    assert.equal(
      call.status,
      "ringing"
    );

    const accepted =
      callService.acceptCall(
        call.callId,
        "receiver-user"
      );

    assert.equal(
      accepted.status,
      "accepted"
    );

    callService.endCall(
      call.callId
    );
  }
);

test(
  "rejects a call only from the receiver",
  () => {
    const call =
      callService.createCall(
        "caller-user",
        "receiver-user"
      );

    assert.throws(
      () =>
        callService.rejectCall(
          call.callId,
          "caller-user"
        ),
      /Only the receiver/
    );

    const rejected =
      callService.rejectCall(
        call.callId,
        "receiver-user"
      );

    assert.equal(
      rejected.status,
      "rejected"
    );
  }
);

test(
  "allows one caller to create multiple group calls",
  () => {
    const firstCall =
      callService.createCall(
        "group-caller",
        "group-receiver-a",
        true
      );

    const secondCall =
      callService.createCall(
        "group-caller",
        "group-receiver-b",
        true
      );

    assert.notEqual(
      firstCall.callId,
      secondCall.callId
    );

    callService.endCall(
      firstCall.callId
    );

    assert.equal(
      callService.getCall(
        firstCall.callId
      ),
      null
    );
    assert.equal(
      callService.getCall(
        secondCall.callId
      ),
      secondCall
    );

    callService.endCall(
      secondCall.callId
    );
  }
);
