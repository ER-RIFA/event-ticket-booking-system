const express = require('express');
const { z } = require('zod');
const { createEventService } = require('../services/eventService');
const { createBookingService } = require('../services/bookingService');
const { authenticate, requireAdmin } = require('../middleware/auth');
const { eventSchema, ticketsSchema } = require('../controllers/validators');
function eventRoutes(db) {
  const router=express.Router(); const events=createEventService(db); const bookings=createBookingService(db);
  router.get('/', (req,res,next)=>{try{res.json({events:events.list()});}catch(e){next(e);}});
  router.get('/search', (req,res,next)=>{try{
    const schema=z.object({q:z.string().optional(),category:z.string().optional(),from:z.string().optional(),to:z.string().optional(),minPrice:z.coerce.number().min(0).optional(),maxPrice:z.coerce.number().min(0).optional()});
    res.json({events:events.search(schema.parse(req.query))});
  }catch(e){next(e);}});
  router.post('/',authenticate,requireAdmin,(req,res,next)=>{try{const data=eventSchema.parse(req.body);res.status(201).json({event:events.create(data)});}catch(e){next(e);}});
  router.put('/:id',authenticate,requireAdmin,(req,res,next)=>{try{const data=eventSchema.parse(req.body);res.json({event:events.update(Number(req.params.id),data)});}catch(e){next(e);}});
  router.delete('/:id',authenticate,requireAdmin,(req,res,next)=>{try{res.json(events.remove(Number(req.params.id)));}catch(e){next(e);}});
  router.post('/:id/add-seats',authenticate,requireAdmin,(req,res,next)=>{try{const {seats}=z.object({seats:z.number().int().positive()}).parse(req.body);res.json({event:events.addSeats(Number(req.params.id),seats)});}catch(e){next(e);}});
  router.post('/:id/book',authenticate,(req,res,next)=>{try{const {tickets}=ticketsSchema.parse(req.body);res.status(201).json({booking:bookings.book(req.user.id,Number(req.params.id),tickets)});}catch(e){next(e);}});
  return router;
}
module.exports = eventRoutes;
