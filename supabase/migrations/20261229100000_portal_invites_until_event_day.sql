-- Open portal invitations stay valid until the event day is over (Oslo time), like new ones
-- (src/lib/portal/rules.ts portalInviteExpiry). Only invitations nobody has accepted or revoked
-- are touched, and a date is only ever moved later, never earlier. This also reopens an
-- invitation that ran out while its event is still ahead: the emailed link works again.
update public.portal_accounts pa
set expires_at = ((coalesce(b.event_end_date, b.event_date) + 1)::timestamp at time zone 'Europe/Oslo')
from public.bookings b
where b.id = pa.booking_id
  and b.organization_id = pa.organization_id
  and pa.accepted_at is null
  and pa.revoked_at is null
  and b.status <> 'cancelled'
  and coalesce(b.event_end_date, b.event_date) is not null
  and ((coalesce(b.event_end_date, b.event_date) + 1)::timestamp at time zone 'Europe/Oslo') > pa.expires_at;
