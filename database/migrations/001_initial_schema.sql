-- ============================================================
-- RideFar - INITIAL DATABASE SCHEMA
-- PostgreSQL + PostGIS
-- ============================================================

-- ============================================================
-- EXTENSIONS
-- ============================================================

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;


-- ============================================================
-- USERS
-- ============================================================

CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    name VARCHAR(100) NOT NULL,

    email VARCHAR(255) NOT NULL UNIQUE,

    phone VARCHAR(20) UNIQUE,

    password_hash TEXT NOT NULL,

    profile_image TEXT,

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- ============================================================
-- VEHICLES
-- ============================================================

CREATE TABLE IF NOT EXISTS vehicles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL
        REFERENCES users(id)
        ON DELETE CASCADE,

    vehicle_type VARCHAR(20) NOT NULL,

    make VARCHAR(100),

    model VARCHAR(100),

    registration_number VARCHAR(50),

    color VARCHAR(50),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT vehicle_type_check
        CHECK (vehicle_type IN ('BIKE', 'CAR'))
);


-- ============================================================
-- RIDES
-- ============================================================

CREATE TABLE IF NOT EXISTS rides (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    creator_id UUID NOT NULL
        REFERENCES users(id)
        ON DELETE RESTRICT,

    name VARCHAR(150) NOT NULL,

    start_address TEXT NOT NULL,

    destination_address TEXT NOT NULL,

    start_location GEOGRAPHY(POINT, 4326) NOT NULL,

    destination_location GEOGRAPHY(POINT, 4326) NOT NULL,

    route_geometry GEOGRAPHY(LINESTRING, 4326),

    planned_start_time TIMESTAMPTZ,

    actual_start_time TIMESTAMPTZ,

    actual_end_time TIMESTAMPTZ,

    max_riders INTEGER,

    join_code VARCHAR(20) NOT NULL UNIQUE,

    status VARCHAR(30) NOT NULL DEFAULT 'CREATED',

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT ride_status_check
        CHECK (
            status IN (
                'CREATED',
                'WAITING',
                'READY',
                'STARTED',
                'PAUSED',
                'COMPLETED',
                'CANCELLED'
            )
        ),

    CONSTRAINT max_riders_check
        CHECK (max_riders IS NULL OR max_riders > 0)
);


-- ============================================================
-- RIDE MEMBERS
-- ============================================================

CREATE TABLE IF NOT EXISTS ride_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    ride_id UUID NOT NULL
        REFERENCES rides(id)
        ON DELETE CASCADE,

    user_id UUID NOT NULL
        REFERENCES users(id)
        ON DELETE CASCADE,

    vehicle_id UUID
        REFERENCES vehicles(id)
        ON DELETE SET NULL,

    role VARCHAR(20) NOT NULL DEFAULT 'RIDER',

    status VARCHAR(30) NOT NULL DEFAULT 'JOINED',

    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    left_at TIMESTAMPTZ,

    UNIQUE (ride_id, user_id),

    CONSTRAINT member_role_check
        CHECK (role IN ('LEADER', 'RIDER')),

    CONSTRAINT member_status_check
        CHECK (
            status IN (
                'INVITED',
                'JOINED',
                'READY',
                'RIDING',
                'PAUSED',
                'LEFT',
                'FINISHED'
            )
        )
);


-- ============================================================
-- RIDE LOCATIONS
-- ============================================================

CREATE TABLE IF NOT EXISTS ride_locations (
    id BIGSERIAL PRIMARY KEY,

    ride_id UUID NOT NULL
        REFERENCES rides(id)
        ON DELETE CASCADE,

    user_id UUID NOT NULL
        REFERENCES users(id)
        ON DELETE CASCADE,

    location GEOGRAPHY(POINT, 4326) NOT NULL,

    speed NUMERIC(7,2),

    heading NUMERIC(7,2),

    accuracy NUMERIC(7,2),

    recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- ============================================================
-- RIDE EVENTS
-- ============================================================

CREATE TABLE IF NOT EXISTS ride_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    ride_id UUID NOT NULL
        REFERENCES rides(id)
        ON DELETE CASCADE,

    user_id UUID NOT NULL
        REFERENCES users(id)
        ON DELETE CASCADE,

    event_type VARCHAR(40) NOT NULL,

    description TEXT,

    location GEOGRAPHY(POINT, 4326),

    severity VARCHAR(20) NOT NULL DEFAULT 'INFO',

    status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    resolved_at TIMESTAMPTZ,

    CONSTRAINT event_type_check
        CHECK (
            event_type IN (
                'BREAK',
                'REFUEL',
                'BIKE_PROBLEM',
                'CAR_PROBLEM',
                'FLAT_TYRE',
                'ENGINE_PROBLEM',
                'ACCIDENT',
                'MEDICAL',
                'LOST',
                'EMERGENCY',
                'OTHER'
            )
        ),

    CONSTRAINT event_severity_check
        CHECK (
            severity IN (
                'INFO',
                'WARNING',
                'HIGH',
                'CRITICAL'
            )
        ),

    CONSTRAINT event_status_check
        CHECK (
            status IN (
                'ACTIVE',
                'ACKNOWLEDGED',
                'RESOLVED',
                'CANCELLED'
            )
        )
);


-- ============================================================
-- EVENT RESPONSES
-- ============================================================

CREATE TABLE IF NOT EXISTS event_responses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    event_id UUID NOT NULL
        REFERENCES ride_events(id)
        ON DELETE CASCADE,

    user_id UUID NOT NULL
        REFERENCES users(id)
        ON DELETE CASCADE,

    response_type VARCHAR(30) NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (event_id, user_id),

    CONSTRAINT response_type_check
        CHECK (
            response_type IN (
                'GOING_TO_HELP',
                'ACKNOWLEDGED',
                'CANNOT_HELP',
                'CONTACTED',
                'RESOLVED'
            )
        )
);


-- ============================================================
-- RIDE MESSAGES
-- ============================================================

CREATE TABLE IF NOT EXISTS ride_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    ride_id UUID NOT NULL
        REFERENCES rides(id)
        ON DELETE CASCADE,

    sender_id UUID NOT NULL
        REFERENCES users(id)
        ON DELETE CASCADE,

    message TEXT NOT NULL,

    message_type VARCHAR(20) NOT NULL DEFAULT 'TEXT',

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT message_type_check
        CHECK (
            message_type IN (
                'TEXT',
                'SYSTEM',
                'ALERT',
                'ANNOUNCEMENT'
            )
        )
);


-- ============================================================
-- INDEXES
-- ============================================================

-- USERS
CREATE INDEX IF NOT EXISTS idx_users_email
    ON users(email);


-- VEHICLES
CREATE INDEX IF NOT EXISTS idx_vehicles_user
    ON vehicles(user_id);

CREATE INDEX IF NOT EXISTS idx_vehicles_type
    ON vehicles(vehicle_type);


-- RIDES
CREATE INDEX IF NOT EXISTS idx_rides_creator
    ON rides(creator_id);

CREATE INDEX IF NOT EXISTS idx_rides_status
    ON rides(status);

CREATE INDEX IF NOT EXISTS idx_rides_join_code
    ON rides(join_code);


-- RIDE MEMBERS
CREATE INDEX IF NOT EXISTS idx_ride_members_ride
    ON ride_members(ride_id);

CREATE INDEX IF NOT EXISTS idx_ride_members_user
    ON ride_members(user_id);

CREATE INDEX IF NOT EXISTS idx_ride_members_vehicle
    ON ride_members(vehicle_id);


-- RIDE LOCATIONS
CREATE INDEX IF NOT EXISTS idx_ride_locations_ride
    ON ride_locations(ride_id);

CREATE INDEX IF NOT EXISTS idx_ride_locations_user
    ON ride_locations(user_id);

CREATE INDEX IF NOT EXISTS idx_ride_locations_time
    ON ride_locations(recorded_at);

CREATE INDEX IF NOT EXISTS idx_ride_locations_location
    ON ride_locations
    USING GIST(location);


-- RIDE EVENTS
CREATE INDEX IF NOT EXISTS idx_ride_events_ride
    ON ride_events(ride_id);

CREATE INDEX IF NOT EXISTS idx_ride_events_user
    ON ride_events(user_id);

CREATE INDEX IF NOT EXISTS idx_ride_events_status
    ON ride_events(status);

CREATE INDEX IF NOT EXISTS idx_ride_events_location
    ON ride_events
    USING GIST(location);


-- EVENT RESPONSES
CREATE INDEX IF NOT EXISTS idx_event_responses_event
    ON event_responses(event_id);

CREATE INDEX IF NOT EXISTS idx_event_responses_user
    ON event_responses(user_id);


-- RIDE MESSAGES
CREATE INDEX IF NOT EXISTS idx_ride_messages_ride
    ON ride_messages(ride_id);

CREATE INDEX IF NOT EXISTS idx_ride_messages_sender
    ON ride_messages(sender_id);

CREATE INDEX IF NOT EXISTS idx_ride_messages_created
    ON ride_messages(created_at);


-- ============================================================
-- FINISHED
-- ============================================================

SELECT 'RideFar database schema created successfully!' AS message;