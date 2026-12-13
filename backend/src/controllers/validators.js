
const { z } = require('zod/v3');

const eventSchema = z.object({
  eventCode: z.string().trim().min(2).max(30),
  name: z.string().trim().min(2).max(120),
  venue: z.string().trim().min(2).max(160),
  category: z.enum([
    'concert',
    'conference',
    'sports',
    'theatre',
    'other',
  ]),
  startsAt: z.string().datetime({ offset: true }),
  ticketPrice: z.number().finite().min(0),
  seatsAvailable: z.number().int().min(0),
});

const updateEventSchema = eventSchema;

const ticketsSchema = z.object({
  tickets: z.number().int().min(1).max(20),
});

const seatsSchema = z.object({
  seats: z.number().int().min(1).max(100000),
});

const idSchema = z.coerce.number().int().positive().safe();

const searchSchema = z.object({
  q: z.string().trim().max(100).optional(),
  category: z.enum([
    'concert',
    'conference',
    'sports',
    'theatre',
    'other',
  ]).optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  minPrice: z.coerce.number().finite().min(0).optional(),
  maxPrice: z.coerce.number().finite().min(0).optional(),
}).refine(
  (filters) =>
    filters.minPrice === undefined ||
    filters.maxPrice === undefined ||
    filters.minPrice <= filters.maxPrice,
  {
    message: 'Minimum price cannot exceed maximum price',
  }
).refine(
  (filters) =>
    !filters.from ||
    !filters.to ||
    new Date(filters.from) <= new Date(filters.to),
  {
    message: 'Start date cannot be after end date',
  }
);

module.exports = {
  eventSchema,
  updateEventSchema,
  ticketsSchema,
  seatsSchema,
  idSchema,
  searchSchema,
};
