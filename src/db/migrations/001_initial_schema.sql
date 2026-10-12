-- Enable PostGIS extension for geo-spatial spatial queries
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Users Table
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    phone_number VARCHAR(20) UNIQUE NOT NULL,
    name TEXT NOT NULL,
    role VARCHAR(20) NOT NULL CHECK (role IN ('DONOR', 'NGO', 'VOLUNTEER', 'ADMIN')),
    organization_name TEXT,
    fssai_license_no TEXT,
    address TEXT,
    location GEOGRAPHY(POINT, 4326) NOT NULL,
    is_verified BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Food Donations Table
CREATE TABLE IF NOT EXISTS food_donations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    donor_id UUID REFERENCES users(id) ON DELETE SET NULL,
    food_type VARCHAR(20) NOT NULL CHECK (food_type IN ('VEG', 'NON_VEG', 'MIXED')),
    meal_category VARCHAR(30) NOT NULL CHECK (meal_category IN ('COOKED_GRAVY', 'COOKED_DRY', 'PACKAGED', 'RAW_PRODUCE')),
    quantity_servings INT NOT NULL CHECK (quantity_servings > 0),
    prep_timestamp TIMESTAMPTZ NOT NULL,
    safety_expiry_timestamp TIMESTAMPTZ NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'ACCEPTED', 'PICKED_UP', 'DELIVERED', 'EXPIRED', 'COMPOST_REROUTED')),
    pickup_address TEXT NOT NULL,
    location GEOGRAPHY(POINT, 4326) NOT NULL,
    verification_otp VARCHAR(4) NOT NULL,
    compost_hub_assigned TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Rescue Assignments Table
CREATE TABLE IF NOT EXISTS rescue_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    donation_id UUID NOT NULL REFERENCES food_donations(id) ON DELETE CASCADE,
    recipient_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    assigned_at TIMESTAMPTZ DEFAULT NOW(),
    picked_up_at TIMESTAMPTZ,
    delivered_at TIMESTAMPTZ,
    proof_of_delivery_url TEXT,
    CONSTRAINT unique_active_donation UNIQUE(donation_id)
);

-- 4. Audit Logs Table
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_type TEXT NOT NULL,
    payload JSONB NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Spatial and Performance Indices
CREATE INDEX IF NOT EXISTS idx_users_location ON users USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_users_role_verified ON users (role, is_verified);
CREATE INDEX IF NOT EXISTS idx_food_donations_location ON food_donations USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_food_donations_status ON food_donations (status);
CREATE INDEX IF NOT EXISTS idx_food_donations_expiry ON food_donations (safety_expiry_timestamp);

-- Function: Find Nearby Recipients (Top 5 within radius meters)
CREATE OR REPLACE FUNCTION find_nearby_recipients(
    donation_lng DOUBLE PRECISION,
    donation_lat DOUBLE PRECISION,
    radius_meters DOUBLE PRECISION DEFAULT 5000,
    max_recipients INT DEFAULT 5
)
RETURNS TABLE (
    id UUID,
    phone_number VARCHAR(20),
    name TEXT,
    role VARCHAR(20),
    organization_name TEXT,
    distance_meters DOUBLE PRECISION
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        u.id,
        u.phone_number,
        u.name,
        u.role,
        u.organization_name,
        ST_Distance(u.location, ST_SetSRID(ST_MakePoint(donation_lng, donation_lat), 4326)::geography) AS distance_meters
    FROM users u
    WHERE 
        u.role IN ('NGO', 'VOLUNTEER')
        AND u.is_verified = TRUE
        AND ST_DWithin(
            u.location,
            ST_SetSRID(ST_MakePoint(donation_lng, donation_lat), 4326)::geography,
            radius_meters
        )
    ORDER BY distance_meters ASC
    LIMIT max_recipients;
END;
$$ LANGUAGE plpgsql;

-- Function: Claim Donation with Atomic Row Lock
CREATE OR REPLACE FUNCTION claim_donation_atomic(
    p_donation_id UUID,
    p_recipient_id UUID
)
RETURNS JSONB AS $$
DECLARE
    v_donation RECORD;
    v_assignment RECORD;
BEGIN
    -- Atomic Row Lock on food_donations
    SELECT * INTO v_donation
    FROM food_donations
    WHERE id = p_donation_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Donation not found');
    END IF;

    IF v_donation.status != 'PENDING' THEN
        RETURN jsonb_build_object(
            'success', false, 
            'error', 'Already claimed or no longer available',
            'current_status', v_donation.status
        );
    END IF;

    IF NOW() >= v_donation.safety_expiry_timestamp THEN
        UPDATE food_donations 
        SET status = 'EXPIRED' 
        WHERE id = p_donation_id;
        
        RETURN jsonb_build_object('success', false, 'error', 'Donation has expired under FSSAI safety policy');
    END IF;

    -- Update donation status
    UPDATE food_donations
    SET status = 'ACCEPTED'
    WHERE id = p_donation_id;

    -- Create assignment record
    INSERT INTO rescue_assignments (donation_id, recipient_id, assigned_at)
    VALUES (p_donation_id, p_recipient_id, NOW())
    RETURNING * INTO v_assignment;

    -- Log Audit
    INSERT INTO audit_logs (event_type, payload)
    VALUES ('DONATION_CLAIMED', jsonb_build_object(
        'donation_id', p_donation_id,
        'recipient_id', p_recipient_id,
        'assignment_id', v_assignment.id
    ));

    RETURN jsonb_build_object(
        'success', true,
        'donation_id', p_donation_id,
        'assignment_id', v_assignment.id,
        'verification_otp', v_donation.verification_otp,
        'pickup_address', v_donation.pickup_address
    );
END;
$$ LANGUAGE plpgsql;
