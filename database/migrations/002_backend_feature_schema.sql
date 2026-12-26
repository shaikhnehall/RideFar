-- ============================================================
-- RideFar - Backend Feature Schema
-- Adds fields and tables used by the current backend.
-- ============================================================

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS reset_token TEXT,
    ADD COLUMN IF NOT EXISTS reset_expires TIMESTAMPTZ;

ALTER TABLE rides
    ADD COLUMN IF NOT EXISTS via_locations JSONB
        NOT NULL DEFAULT '[]'::jsonb;

CREATE TABLE IF NOT EXISTS friend_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    sender_id UUID NOT NULL
        REFERENCES users(id)
        ON DELETE CASCADE,

    receiver_id UUID NOT NULL
        REFERENCES users(id)
        ON DELETE CASCADE,

    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    responded_at TIMESTAMPTZ,

    CONSTRAINT friend_requests_no_self
        CHECK (sender_id <> receiver_id),

    CONSTRAINT friend_requests_status_check
        CHECK (
            status IN (
                'PENDING',
                'ACCEPTED',
                'REJECTED'
            )
        ),

    CONSTRAINT friend_requests_sender_receiver_unique
        UNIQUE (sender_id, receiver_id)
);

CREATE TABLE IF NOT EXISTS ride_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    ride_id UUID NOT NULL
        REFERENCES rides(id)
        ON DELETE CASCADE,

    sender_id UUID NOT NULL
        REFERENCES users(id)
        ON DELETE CASCADE,

    receiver_id UUID NOT NULL
        REFERENCES users(id)
        ON DELETE CASCADE,

    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    responded_at TIMESTAMPTZ,

    CONSTRAINT ride_requests_status_check
        CHECK (
            status IN (
                'PENDING',
                'ACCEPTED',
                'REJECTED'
            )
        )
);

CREATE UNIQUE INDEX IF NOT EXISTS
    ride_locations_ride_user_unique
    ON ride_locations(ride_id, user_id);

CREATE INDEX IF NOT EXISTS
    idx_friend_requests_sender
    ON friend_requests(sender_id);

CREATE INDEX IF NOT EXISTS
    idx_friend_requests_receiver
    ON friend_requests(receiver_id);

CREATE INDEX IF NOT EXISTS
    idx_ride_requests_sender
    ON ride_requests(sender_id);

CREATE INDEX IF NOT EXISTS
    idx_ride_requests_receiver
    ON ride_requests(receiver_id);

CREATE INDEX IF NOT EXISTS
    idx_ride_requests_ride
    ON ride_requests(ride_id);
