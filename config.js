/* BAT Tracker connection settings.
   Both values are meant to be public: the publishable key only works together with the access rules in
   sql/01-schema.sql, which let nobody read or write anything without signing in.
   Never put the secret (service_role) key or the database password here. */
window.BAT_CONFIG = {
  url: "https://pqibwmxoeltuxwtxwiem.supabase.co",
  key: "sb_publishable_XY1WdqZPo08u6LgCJHLMkg__ExchqdX",
  repo: "https://github.com/Plex-Dream-Team/bat-tracker"
};
