-- Solar Data Cache Table for Production Use
-- This table stores Google Solar API responses to reduce API costs and improve performance

CREATE TABLE IF NOT EXISTS solar_data_cache (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    cache_key TEXT NOT NULL,
    latitude DECIMAL(10, 7) NOT NULL,
    longitude DECIMAL(10, 7) NOT NULL,
    solar_data JSONB NOT NULL,
    api_version TEXT DEFAULT 'v1',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    expires_at TIMESTAMP WITH TIME ZONE DEFAULT (NOW() + INTERVAL '24 hours') NOT NULL,
    access_count INTEGER DEFAULT 1,
    last_accessed_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- Create unique index on cache_key for fast lookups
CREATE UNIQUE INDEX IF NOT EXISTS solar_data_cache_cache_key_idx 
ON solar_data_cache (cache_key);

-- Create index on coordinates for spatial queries
CREATE INDEX IF NOT EXISTS solar_data_cache_coordinates_idx 
ON solar_data_cache (latitude, longitude);

-- Create index on expires_at for cleanup queries
CREATE INDEX IF NOT EXISTS solar_data_cache_expires_at_idx 
ON solar_data_cache (expires_at);

-- Create index on created_at for analytics
CREATE INDEX IF NOT EXISTS solar_data_cache_created_at_idx 
ON solar_data_cache (created_at);

-- Enable Row Level Security
ALTER TABLE solar_data_cache ENABLE ROW LEVEL SECURITY;

-- Policy to allow all authenticated users to read cached data
CREATE POLICY "Allow authenticated users to read solar cache" 
ON solar_data_cache FOR SELECT 
TO authenticated 
USING (true);

-- Policy to allow all authenticated users to insert new cache entries
CREATE POLICY "Allow authenticated users to insert solar cache" 
ON solar_data_cache FOR INSERT 
TO authenticated 
WITH CHECK (true);

-- Policy to allow users to update access count and last_accessed_at
CREATE POLICY "Allow authenticated users to update solar cache access" 
ON solar_data_cache FOR UPDATE 
TO authenticated 
USING (true)
WITH CHECK (true);

-- Function to automatically clean up expired cache entries
CREATE OR REPLACE FUNCTION cleanup_expired_solar_cache()
RETURNS void AS $$
BEGIN
    DELETE FROM solar_data_cache 
    WHERE expires_at < NOW();
END;
$$ LANGUAGE plpgsql;

-- Function to get or create cache entry with automatic cleanup
CREATE OR REPLACE FUNCTION get_solar_cache(
    p_latitude DECIMAL(10, 7),
    p_longitude DECIMAL(10, 7)
)
RETURNS JSONB AS $$
DECLARE
    cache_key TEXT;
    result JSONB;
BEGIN
    -- Generate cache key (round to 3 decimal places for ~100m precision)
    cache_key := ROUND(p_latitude, 3)::TEXT || '_' || ROUND(p_longitude, 3)::TEXT;
    
    -- Try to get cached data
    SELECT solar_data INTO result
    FROM solar_data_cache
    WHERE solar_data_cache.cache_key = get_solar_cache.cache_key
    AND expires_at > NOW();
    
    -- Update access count if found
    IF result IS NOT NULL THEN
        UPDATE solar_data_cache 
        SET 
            access_count = access_count + 1,
            last_accessed_at = NOW()
        WHERE solar_data_cache.cache_key = get_solar_cache.cache_key;
    END IF;
    
    RETURN result;
END;
$$ LANGUAGE plpgsql;

-- Function to set cache entry
CREATE OR REPLACE FUNCTION set_solar_cache(
    p_latitude DECIMAL(10, 7),
    p_longitude DECIMAL(10, 7),
    p_solar_data JSONB,
    p_api_version TEXT DEFAULT 'v1'
)
RETURNS void AS $$
DECLARE
    cache_key TEXT;
BEGIN
    -- Generate cache key
    cache_key := ROUND(p_latitude, 3)::TEXT || '_' || ROUND(p_longitude, 3)::TEXT;
    
    -- Insert or update cache entry
    INSERT INTO solar_data_cache (
        cache_key,
        latitude,
        longitude,
        solar_data,
        api_version
    ) VALUES (
        cache_key,
        p_latitude,
        p_longitude,
        p_solar_data,
        p_api_version
    )
    ON CONFLICT (cache_key) DO UPDATE SET
        solar_data = EXCLUDED.solar_data,
        api_version = EXCLUDED.api_version,
        expires_at = NOW() + INTERVAL '24 hours',
        access_count = solar_data_cache.access_count + 1,
        last_accessed_at = NOW();
END;
$$ LANGUAGE plpgsql;

-- Create a view for cache analytics
CREATE OR REPLACE VIEW solar_cache_analytics AS
SELECT 
    DATE_TRUNC('day', created_at) as date,
    COUNT(*) as new_entries,
    SUM(access_count) as total_accesses,
    AVG(access_count) as avg_accesses_per_entry,
    COUNT(CASE WHEN expires_at > NOW() THEN 1 END) as active_entries,
    COUNT(CASE WHEN expires_at <= NOW() THEN 1 END) as expired_entries
FROM solar_data_cache
GROUP BY DATE_TRUNC('day', created_at)
ORDER BY date DESC;

-- Grant permissions to authenticated users
GRANT SELECT ON solar_cache_analytics TO authenticated;

-- Schedule automatic cleanup (run daily)
-- Note: This requires the pg_cron extension to be enabled
-- SELECT cron.schedule('cleanup-solar-cache', '0 2 * * *', 'SELECT cleanup_expired_solar_cache();');

COMMENT ON TABLE solar_data_cache IS 'Cache table for Google Solar API responses to reduce API costs and improve performance';
COMMENT ON COLUMN solar_data_cache.cache_key IS 'Unique cache key based on rounded coordinates';
COMMENT ON COLUMN solar_data_cache.solar_data IS 'Complete Google Solar API response including building insights and data layers';
COMMENT ON COLUMN solar_data_cache.access_count IS 'Number of times this cache entry has been accessed';
COMMENT ON COLUMN solar_data_cache.expires_at IS 'When this cache entry expires (default 24 hours)';

