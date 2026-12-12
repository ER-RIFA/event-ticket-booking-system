
const express = require("express");
const HttpError = require("../utils/httpError");

const { authenticate, requireAdmin } = require("../middleware/auth");

const {
  ticketsSchema,
  eventSchema,
  updateEventSchema,
  seatsSchema,
  idSchema,
  searchSchema,
} = require("../controllers/validators");

const { createEventService } = require("../services/eventService");
const { createBookingService } = require("../services/bookingService");

function eventRoutes(db) {
  const router = express.Router();

  const events = createEventService(db);
  const bookings = createBookingService(db);

  function parseId(value) {
    const result = idSchema.safeParse(value);

    if (!result.success) {
      throw new HttpError(400, "Invalid event ID");
    }

    return result.data;
  }

  // Get upcoming events
  router.get("/", (req, res, next) => {
    try {
      res.json({ events: events.list() });
    } catch (error) {
      next(error);
    }
  });

  // Search events
  router.get("/search", (req, res, next) => {
    try {
      const filters = searchSchema.parse(req.query);
      res.json({ events: events.search(filters) });
    } catch (error) {
      next(error);
    }
  });

  // Create event (Admin only)
  router.post("/", authenticate, requireAdmin, (req, res, next) => {
    try {
      const data = eventSchema.parse(req.body);
      const event = events.create(data);

      res.status(201).json({ event });
    } catch (error) {
      next(error);
    }
  });

  // Book tickets
  router.post("/:id/book", authenticate, (req, res, next) => {
    try {
      const eventId = parseId(req.params.id);
      const { tickets } = ticketsSchema.parse(req.body);
      const idempotencyKey = req.get("Idempotency-Key");

      const booking = bookings.book(
        req.user.id,
        eventId,
        tickets,
        idempotencyKey
      );

      res.status(201).json({ booking });
    } catch (error) {
      next(error);
    }
  });

  // Add seats (Admin only)
  router.post("/:id/add-seats", authenticate, requireAdmin, (req, res, next) => {
    try {
      const eventId = parseId(req.params.id);
      const { seats } = seatsSchema.parse(req.body);
      const event = events.addSeats(eventId, seats);

      res.json({ event });
    } catch (error) {
      next(error);
    }
  });

  // Update event (Admin only)
  router.put("/:id", authenticate, requireAdmin, (req, res, next) => {
    try {
      const eventId = parseId(req.params.id);
      const data = updateEventSchema.parse(req.body);
      const event = events.update(eventId, data);

      res.json({ event });
    } catch (error) {
      next(error);
    }
  });

  // Delete event (Admin only)
  router.delete("/:id", authenticate, requireAdmin, (req, res, next) => {
    try {
      const eventId = parseId(req.params.id);
      const result = events.remove(eventId);

      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  return router;
}

module.exports = eventRoutes;
