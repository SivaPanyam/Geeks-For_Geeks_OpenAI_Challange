module.exports = function postgresConfig(connectionString) {
  var config = { connectionString: connectionString };
  if (!connectionString) return config;
  var url = new URL(connectionString);
  var hostname = url.hostname.toLowerCase();
  var supabase = hostname.endsWith('.supabase.co') || hostname.endsWith('.pooler.supabase.com');
  var sslmode = url.searchParams.get('sslmode');
  if (supabase || sslmode === 'require' || sslmode === 'verify-ca' || sslmode === 'verify-full') {
    url.searchParams.delete('sslmode');
    config.connectionString = url.toString();
    config.ssl = { rejectUnauthorized: true };
  }
  return config;
};
