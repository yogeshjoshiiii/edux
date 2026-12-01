SELECT
  s.name AS school_name,
  s.slug AS school_slug,
  s.status AS school_status,
  s.country,
  s.currency,
  s.timezone,
  u.displayName AS admin_name,
  u.email AS admin_email,
  u.status AS admin_status,
  m.role,
  m.isActive AS membership_active,
  sub.status AS subscription_status,
  sub.trialEndsAt
FROM School AS s
JOIN SchoolMembership AS m ON m.schoolId = s.id
JOIN User AS u ON u.id = m.userId
LEFT JOIN Subscription AS sub ON sub.schoolId = s.id
WHERE s.slug = 'sunrise-international'
  AND u.email = 'admin@sunrise.edu.np';
