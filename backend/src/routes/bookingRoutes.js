
const express = require('express');

const { authenticate } = require('../middleware/auth');
const { createBookingService } = require('../services/bookingService');
const HttpError = require('../utils/httpError');

function bookingRoutes(db) {
  const router = express.Router();
  const service = createBookingService(db);

  router.use(authenticate);

  router.get('/me', async (req, res, next) => {
    try {
      const bookings = await service.mine(req.user.id);

      return res.json({ bookings });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/:id/cancel', async (req, res, next) => {
    try {
      const bookingId = Number(req.params.id);

      if (
        !Number.isSafeInteger(bookingId) ||
        bookingId <= 0
      ) {
        throw new HttpError(400, 'Invalid booking ID');
      }

      const booking = await service.cancel(
        req.user.id,
        bookingId
      );

      return res.json({ booking });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}

module.exports = bookingRoutes;
