// Env mặc định cho test — tránh crash khi service khởi tạo Supabase client.
process.env.NEXT_PUBLIC_SUPABASE_URL ||= "https://test-project.supabase.co";
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||= "test-publishable-key";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "test-service-role-key";

// Đảm bảo test chạy nhánh Fail-Open / In-Memory khi không mock Redis
process.env.REDIS_URL = "";
process.env.UPSTASH_REDIS_REST_URL = "";
process.env.UPSTASH_REDIS_REST_TOKEN = "";
delete process.env.CACHE_INVALIDATE_SECRET;
