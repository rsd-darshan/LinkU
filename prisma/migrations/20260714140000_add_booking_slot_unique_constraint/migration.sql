-- AddUniqueConstraint (prevents two concurrent bookings from claiming the same mentor slot)
CREATE UNIQUE INDEX "Booking_mentorId_startTime_key" ON "Booking"("mentorId", "startTime");
