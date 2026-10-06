--
-- PostgreSQL database dump
--

-- Dumped from database version 16.4 (Debian 16.4-1.pgdg110+2)
-- Dumped by pg_dump version 16.4 (Debian 16.4-1.pgdg110+2)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: pgcrypto; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;


--
-- Name: EXTENSION pgcrypto; Type: COMMENT; Schema: -; Owner: 
--

COMMENT ON EXTENSION pgcrypto IS 'cryptographic functions';


--
-- Name: postgis; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA public;


--
-- Name: EXTENSION postgis; Type: COMMENT; Schema: -; Owner: 
--

COMMENT ON EXTENSION postgis IS 'PostGIS geometry and geography spatial types and functions';


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: event_responses; Type: TABLE; Schema: public; Owner: ride_user
--

CREATE TABLE public.event_responses (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    event_id uuid NOT NULL,
    user_id uuid NOT NULL,
    response_type character varying(30) NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT response_type_check CHECK (((response_type)::text = ANY ((ARRAY['GOING_TO_HELP'::character varying, 'ACKNOWLEDGED'::character varying, 'CANNOT_HELP'::character varying, 'CONTACTED'::character varying, 'RESOLVED'::character varying])::text[])))
);


ALTER TABLE public.event_responses OWNER TO ride_user;

--
-- Name: friend_requests; Type: TABLE; Schema: public; Owner: ride_user
--

CREATE TABLE public.friend_requests (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    sender_id uuid NOT NULL,
    receiver_id uuid NOT NULL,
    status character varying(20) DEFAULT 'PENDING'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    responded_at timestamp with time zone,
    CONSTRAINT friend_requests_no_self CHECK ((sender_id <> receiver_id)),
    CONSTRAINT friend_requests_status_check CHECK (((status)::text = ANY ((ARRAY['PENDING'::character varying, 'ACCEPTED'::character varying, 'REJECTED'::character varying])::text[])))
);


ALTER TABLE public.friend_requests OWNER TO ride_user;

--
-- Name: ride_events; Type: TABLE; Schema: public; Owner: ride_user
--

CREATE TABLE public.ride_events (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    ride_id uuid NOT NULL,
    user_id uuid NOT NULL,
    event_type character varying(40) NOT NULL,
    description text,
    location public.geography(Point,4326),
    severity character varying(20) DEFAULT 'INFO'::character varying NOT NULL,
    status character varying(30) DEFAULT 'ACTIVE'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    resolved_at timestamp with time zone,
    CONSTRAINT event_severity_check CHECK (((severity)::text = ANY ((ARRAY['INFO'::character varying, 'WARNING'::character varying, 'HIGH'::character varying, 'CRITICAL'::character varying])::text[]))),
    CONSTRAINT event_status_check CHECK (((status)::text = ANY ((ARRAY['ACTIVE'::character varying, 'ACKNOWLEDGED'::character varying, 'RESOLVED'::character varying, 'CANCELLED'::character varying])::text[]))),
    CONSTRAINT event_type_check CHECK (((event_type)::text = ANY ((ARRAY['BREAK'::character varying, 'REFUEL'::character varying, 'BIKE_PROBLEM'::character varying, 'CAR_PROBLEM'::character varying, 'FLAT_TYRE'::character varying, 'ENGINE_PROBLEM'::character varying, 'ACCIDENT'::character varying, 'MEDICAL'::character varying, 'LOST'::character varying, 'EMERGENCY'::character varying, 'OTHER'::character varying])::text[])))
);


ALTER TABLE public.ride_events OWNER TO ride_user;

--
-- Name: ride_locations; Type: TABLE; Schema: public; Owner: ride_user
--

CREATE TABLE public.ride_locations (
    id bigint NOT NULL,
    ride_id uuid NOT NULL,
    user_id uuid NOT NULL,
    location public.geography(Point,4326) NOT NULL,
    speed numeric(7,2),
    heading numeric(7,2),
    accuracy numeric(7,2),
    recorded_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.ride_locations OWNER TO ride_user;

--
-- Name: ride_locations_id_seq; Type: SEQUENCE; Schema: public; Owner: ride_user
--

CREATE SEQUENCE public.ride_locations_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.ride_locations_id_seq OWNER TO ride_user;

--
-- Name: ride_locations_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: ride_user
--

ALTER SEQUENCE public.ride_locations_id_seq OWNED BY public.ride_locations.id;


--
-- Name: ride_members; Type: TABLE; Schema: public; Owner: ride_user
--

CREATE TABLE public.ride_members (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    ride_id uuid NOT NULL,
    user_id uuid NOT NULL,
    vehicle_id uuid,
    role character varying(20) DEFAULT 'RIDER'::character varying NOT NULL,
    status character varying(30) DEFAULT 'JOINED'::character varying NOT NULL,
    joined_at timestamp with time zone DEFAULT now() NOT NULL,
    left_at timestamp with time zone,
    CONSTRAINT member_role_check CHECK (((role)::text = ANY ((ARRAY['LEADER'::character varying, 'RIDER'::character varying])::text[]))),
    CONSTRAINT member_status_check CHECK (((status)::text = ANY ((ARRAY['INVITED'::character varying, 'JOINED'::character varying, 'READY'::character varying, 'RIDING'::character varying, 'PAUSED'::character varying, 'LEFT'::character varying, 'FINISHED'::character varying])::text[])))
);


ALTER TABLE public.ride_members OWNER TO ride_user;

--
-- Name: ride_messages; Type: TABLE; Schema: public; Owner: ride_user
--

CREATE TABLE public.ride_messages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    ride_id uuid NOT NULL,
    sender_id uuid NOT NULL,
    message text NOT NULL,
    message_type character varying(20) DEFAULT 'TEXT'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT message_type_check CHECK (((message_type)::text = ANY ((ARRAY['TEXT'::character varying, 'SYSTEM'::character varying, 'ALERT'::character varying, 'ANNOUNCEMENT'::character varying])::text[])))
);


ALTER TABLE public.ride_messages OWNER TO ride_user;

--
-- Name: ride_requests; Type: TABLE; Schema: public; Owner: ride_user
--

CREATE TABLE public.ride_requests (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    ride_id uuid NOT NULL,
    sender_id uuid NOT NULL,
    receiver_id uuid NOT NULL,
    status character varying(20) DEFAULT 'PENDING'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    responded_at timestamp with time zone,
    CONSTRAINT ride_requests_status_check CHECK (((status)::text = ANY ((ARRAY['PENDING'::character varying, 'ACCEPTED'::character varying, 'REJECTED'::character varying])::text[])))
);


ALTER TABLE public.ride_requests OWNER TO ride_user;

--
-- Name: rides; Type: TABLE; Schema: public; Owner: ride_user
--

CREATE TABLE public.rides (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    creator_id uuid NOT NULL,
    name character varying(150) NOT NULL,
    start_address text NOT NULL,
    destination_address text NOT NULL,
    start_location public.geography(Point,4326) NOT NULL,
    destination_location public.geography(Point,4326) NOT NULL,
    route_geometry public.geography(LineString,4326),
    planned_start_time timestamp with time zone,
    actual_start_time timestamp with time zone,
    actual_end_time timestamp with time zone,
    max_riders integer,
    join_code character varying(20) NOT NULL,
    status character varying(30) DEFAULT 'CREATED'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    via_locations jsonb DEFAULT '[]'::jsonb,
    CONSTRAINT max_riders_check CHECK (((max_riders IS NULL) OR (max_riders > 0))),
    CONSTRAINT ride_status_check CHECK (((status)::text = ANY ((ARRAY['CREATED'::character varying, 'WAITING'::character varying, 'READY'::character varying, 'STARTED'::character varying, 'PAUSED'::character varying, 'COMPLETED'::character varying, 'CANCELLED'::character varying])::text[])))
);


ALTER TABLE public.rides OWNER TO ride_user;

--
-- Name: users; Type: TABLE; Schema: public; Owner: ride_user
--

CREATE TABLE public.users (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying(100) NOT NULL,
    email character varying(255) NOT NULL,
    phone character varying(20),
    password_hash text NOT NULL,
    profile_image text,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    reset_token text,
    reset_expires timestamp with time zone
);


ALTER TABLE public.users OWNER TO ride_user;

--
-- Name: vehicles; Type: TABLE; Schema: public; Owner: ride_user
--

CREATE TABLE public.vehicles (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    vehicle_type character varying(20) NOT NULL,
    make character varying(100),
    model character varying(100),
    registration_number character varying(50),
    color character varying(50),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT vehicle_type_check CHECK (((vehicle_type)::text = ANY ((ARRAY['BIKE'::character varying, 'CAR'::character varying])::text[])))
);


ALTER TABLE public.vehicles OWNER TO ride_user;

--
-- Name: ride_locations id; Type: DEFAULT; Schema: public; Owner: ride_user
--

ALTER TABLE ONLY public.ride_locations ALTER COLUMN id SET DEFAULT nextval('public.ride_locations_id_seq'::regclass);


--
-- Name: event_responses event_responses_event_id_user_id_key; Type: CONSTRAINT; Schema: public; Owner: ride_user
--

ALTER TABLE ONLY public.event_responses
    ADD CONSTRAINT event_responses_event_id_user_id_key UNIQUE (event_id, user_id);


--
-- Name: event_responses event_responses_pkey; Type: CONSTRAINT; Schema: public; Owner: ride_user
--

ALTER TABLE ONLY public.event_responses
    ADD CONSTRAINT event_responses_pkey PRIMARY KEY (id);


--
-- Name: friend_requests friend_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: ride_user
--

ALTER TABLE ONLY public.friend_requests
    ADD CONSTRAINT friend_requests_pkey PRIMARY KEY (id);


--
-- Name: friend_requests friend_requests_sender_receiver_unique; Type: CONSTRAINT; Schema: public; Owner: ride_user
--

ALTER TABLE ONLY public.friend_requests
    ADD CONSTRAINT friend_requests_sender_receiver_unique UNIQUE (sender_id, receiver_id);


--
-- Name: ride_events ride_events_pkey; Type: CONSTRAINT; Schema: public; Owner: ride_user
--

ALTER TABLE ONLY public.ride_events
    ADD CONSTRAINT ride_events_pkey PRIMARY KEY (id);


--
-- Name: ride_locations ride_locations_pkey; Type: CONSTRAINT; Schema: public; Owner: ride_user
--

ALTER TABLE ONLY public.ride_locations
    ADD CONSTRAINT ride_locations_pkey PRIMARY KEY (id);


--
-- Name: ride_locations ride_locations_ride_user_unique; Type: CONSTRAINT; Schema: public; Owner: ride_user
--

ALTER TABLE ONLY public.ride_locations
    ADD CONSTRAINT ride_locations_ride_user_unique UNIQUE (ride_id, user_id);


--
-- Name: ride_members ride_members_pkey; Type: CONSTRAINT; Schema: public; Owner: ride_user
--

ALTER TABLE ONLY public.ride_members
    ADD CONSTRAINT ride_members_pkey PRIMARY KEY (id);


--
-- Name: ride_members ride_members_ride_id_user_id_key; Type: CONSTRAINT; Schema: public; Owner: ride_user
--

ALTER TABLE ONLY public.ride_members
    ADD CONSTRAINT ride_members_ride_id_user_id_key UNIQUE (ride_id, user_id);


--
-- Name: ride_messages ride_messages_pkey; Type: CONSTRAINT; Schema: public; Owner: ride_user
--

ALTER TABLE ONLY public.ride_messages
    ADD CONSTRAINT ride_messages_pkey PRIMARY KEY (id);


--
-- Name: ride_requests ride_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: ride_user
--

ALTER TABLE ONLY public.ride_requests
    ADD CONSTRAINT ride_requests_pkey PRIMARY KEY (id);


--
-- Name: rides rides_join_code_key; Type: CONSTRAINT; Schema: public; Owner: ride_user
--

ALTER TABLE ONLY public.rides
    ADD CONSTRAINT rides_join_code_key UNIQUE (join_code);


--
-- Name: rides rides_pkey; Type: CONSTRAINT; Schema: public; Owner: ride_user
--

ALTER TABLE ONLY public.rides
    ADD CONSTRAINT rides_pkey PRIMARY KEY (id);


--
-- Name: users users_email_key; Type: CONSTRAINT; Schema: public; Owner: ride_user
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_email_key UNIQUE (email);


--
-- Name: users users_phone_key; Type: CONSTRAINT; Schema: public; Owner: ride_user
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_phone_key UNIQUE (phone);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: ride_user
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: vehicles vehicles_pkey; Type: CONSTRAINT; Schema: public; Owner: ride_user
--

ALTER TABLE ONLY public.vehicles
    ADD CONSTRAINT vehicles_pkey PRIMARY KEY (id);


--
-- Name: idx_event_responses_event; Type: INDEX; Schema: public; Owner: ride_user
--

CREATE INDEX idx_event_responses_event ON public.event_responses USING btree (event_id);


--
-- Name: idx_event_responses_user; Type: INDEX; Schema: public; Owner: ride_user
--

CREATE INDEX idx_event_responses_user ON public.event_responses USING btree (user_id);


--
-- Name: idx_ride_events_location; Type: INDEX; Schema: public; Owner: ride_user
--

CREATE INDEX idx_ride_events_location ON public.ride_events USING gist (location);


--
-- Name: idx_ride_events_ride; Type: INDEX; Schema: public; Owner: ride_user
--

CREATE INDEX idx_ride_events_ride ON public.ride_events USING btree (ride_id);


--
-- Name: idx_ride_events_status; Type: INDEX; Schema: public; Owner: ride_user
--

CREATE INDEX idx_ride_events_status ON public.ride_events USING btree (status);


--
-- Name: idx_ride_events_user; Type: INDEX; Schema: public; Owner: ride_user
--

CREATE INDEX idx_ride_events_user ON public.ride_events USING btree (user_id);


--
-- Name: idx_ride_locations_location; Type: INDEX; Schema: public; Owner: ride_user
--

CREATE INDEX idx_ride_locations_location ON public.ride_locations USING gist (location);


--
-- Name: idx_ride_locations_ride; Type: INDEX; Schema: public; Owner: ride_user
--

CREATE INDEX idx_ride_locations_ride ON public.ride_locations USING btree (ride_id);


--
-- Name: idx_ride_locations_time; Type: INDEX; Schema: public; Owner: ride_user
--

CREATE INDEX idx_ride_locations_time ON public.ride_locations USING btree (recorded_at);


--
-- Name: idx_ride_locations_user; Type: INDEX; Schema: public; Owner: ride_user
--

CREATE INDEX idx_ride_locations_user ON public.ride_locations USING btree (user_id);


--
-- Name: idx_ride_members_ride; Type: INDEX; Schema: public; Owner: ride_user
--

CREATE INDEX idx_ride_members_ride ON public.ride_members USING btree (ride_id);


--
-- Name: idx_ride_members_user; Type: INDEX; Schema: public; Owner: ride_user
--

CREATE INDEX idx_ride_members_user ON public.ride_members USING btree (user_id);


--
-- Name: idx_ride_members_vehicle; Type: INDEX; Schema: public; Owner: ride_user
--

CREATE INDEX idx_ride_members_vehicle ON public.ride_members USING btree (vehicle_id);


--
-- Name: idx_ride_messages_created; Type: INDEX; Schema: public; Owner: ride_user
--

CREATE INDEX idx_ride_messages_created ON public.ride_messages USING btree (created_at);


--
-- Name: idx_ride_messages_ride; Type: INDEX; Schema: public; Owner: ride_user
--

CREATE INDEX idx_ride_messages_ride ON public.ride_messages USING btree (ride_id);


--
-- Name: idx_ride_messages_sender; Type: INDEX; Schema: public; Owner: ride_user
--

CREATE INDEX idx_ride_messages_sender ON public.ride_messages USING btree (sender_id);


--
-- Name: idx_rides_creator; Type: INDEX; Schema: public; Owner: ride_user
--

CREATE INDEX idx_rides_creator ON public.rides USING btree (creator_id);


--
-- Name: idx_rides_join_code; Type: INDEX; Schema: public; Owner: ride_user
--

CREATE INDEX idx_rides_join_code ON public.rides USING btree (join_code);


--
-- Name: idx_rides_status; Type: INDEX; Schema: public; Owner: ride_user
--

CREATE INDEX idx_rides_status ON public.rides USING btree (status);


--
-- Name: idx_users_email; Type: INDEX; Schema: public; Owner: ride_user
--

CREATE INDEX idx_users_email ON public.users USING btree (email);


--
-- Name: idx_vehicles_type; Type: INDEX; Schema: public; Owner: ride_user
--

CREATE INDEX idx_vehicles_type ON public.vehicles USING btree (vehicle_type);


--
-- Name: idx_vehicles_user; Type: INDEX; Schema: public; Owner: ride_user
--

CREATE INDEX idx_vehicles_user ON public.vehicles USING btree (user_id);


--
-- Name: event_responses event_responses_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ride_user
--

ALTER TABLE ONLY public.event_responses
    ADD CONSTRAINT event_responses_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.ride_events(id) ON DELETE CASCADE;


--
-- Name: event_responses event_responses_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ride_user
--

ALTER TABLE ONLY public.event_responses
    ADD CONSTRAINT event_responses_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: friend_requests friend_requests_receiver_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ride_user
--

ALTER TABLE ONLY public.friend_requests
    ADD CONSTRAINT friend_requests_receiver_id_fkey FOREIGN KEY (receiver_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: friend_requests friend_requests_sender_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ride_user
--

ALTER TABLE ONLY public.friend_requests
    ADD CONSTRAINT friend_requests_sender_id_fkey FOREIGN KEY (sender_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: ride_events ride_events_ride_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ride_user
--

ALTER TABLE ONLY public.ride_events
    ADD CONSTRAINT ride_events_ride_id_fkey FOREIGN KEY (ride_id) REFERENCES public.rides(id) ON DELETE CASCADE;


--
-- Name: ride_events ride_events_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ride_user
--

ALTER TABLE ONLY public.ride_events
    ADD CONSTRAINT ride_events_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: ride_locations ride_locations_ride_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ride_user
--

ALTER TABLE ONLY public.ride_locations
    ADD CONSTRAINT ride_locations_ride_id_fkey FOREIGN KEY (ride_id) REFERENCES public.rides(id) ON DELETE CASCADE;


--
-- Name: ride_locations ride_locations_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ride_user
--

ALTER TABLE ONLY public.ride_locations
    ADD CONSTRAINT ride_locations_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: ride_members ride_members_ride_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ride_user
--

ALTER TABLE ONLY public.ride_members
    ADD CONSTRAINT ride_members_ride_id_fkey FOREIGN KEY (ride_id) REFERENCES public.rides(id) ON DELETE CASCADE;


--
-- Name: ride_members ride_members_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ride_user
--

ALTER TABLE ONLY public.ride_members
    ADD CONSTRAINT ride_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: ride_members ride_members_vehicle_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ride_user
--

ALTER TABLE ONLY public.ride_members
    ADD CONSTRAINT ride_members_vehicle_id_fkey FOREIGN KEY (vehicle_id) REFERENCES public.vehicles(id) ON DELETE SET NULL;


--
-- Name: ride_messages ride_messages_ride_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ride_user
--

ALTER TABLE ONLY public.ride_messages
    ADD CONSTRAINT ride_messages_ride_id_fkey FOREIGN KEY (ride_id) REFERENCES public.rides(id) ON DELETE CASCADE;


--
-- Name: ride_messages ride_messages_sender_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ride_user
--

ALTER TABLE ONLY public.ride_messages
    ADD CONSTRAINT ride_messages_sender_id_fkey FOREIGN KEY (sender_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: ride_requests ride_requests_receiver_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ride_user
--

ALTER TABLE ONLY public.ride_requests
    ADD CONSTRAINT ride_requests_receiver_id_fkey FOREIGN KEY (receiver_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: ride_requests ride_requests_ride_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ride_user
--

ALTER TABLE ONLY public.ride_requests
    ADD CONSTRAINT ride_requests_ride_id_fkey FOREIGN KEY (ride_id) REFERENCES public.rides(id) ON DELETE CASCADE;


--
-- Name: ride_requests ride_requests_sender_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ride_user
--

ALTER TABLE ONLY public.ride_requests
    ADD CONSTRAINT ride_requests_sender_id_fkey FOREIGN KEY (sender_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: rides rides_creator_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ride_user
--

ALTER TABLE ONLY public.rides
    ADD CONSTRAINT rides_creator_id_fkey FOREIGN KEY (creator_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: vehicles vehicles_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ride_user
--

ALTER TABLE ONLY public.vehicles
    ADD CONSTRAINT vehicles_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

