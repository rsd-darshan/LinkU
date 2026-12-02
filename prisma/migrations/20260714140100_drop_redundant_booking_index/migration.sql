-- DropIndex
-- Pre-existing (mentorId, startTime, endTime) unique index (not tracked by prior migrations) is
-- superseded by Booking_mentorId_startTime_key: two bookings with the same mentor and startTime
-- but different durationMinutes had different endTime and could both pass the old constraint,
-- double-booking the mentor. The narrower (mentorId, startTime) constraint closes that gap.
DROP INDEX IF EXISTS "Booking_mentorId_startTime_endTime_key";
