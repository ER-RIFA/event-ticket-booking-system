const { z } = require('zod');
const eventSchema = z.object({
  eventCode: z.string().trim().min(2).max(30), name: z.string().trim().min(2).max(120),
  venue: z.string().trim().min(2).max(160), category: z.enum(['concert','conference','sports','theatre','other']),
  startsAt: z.string().datetime({ offset: true }), ticketPrice: z.number().finite().min(0),
  seatsAvailable: z.number().int().min(0)
});
const ticketsSchema = z.object({ tickets: z.number().int().min(1) });
module.exports = { eventSchema, ticketsSchema };
