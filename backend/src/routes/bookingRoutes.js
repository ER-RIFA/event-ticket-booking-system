const express=require('express');
const {authenticate}=require('../middleware/auth');
const {createBookingService}=require('../services/bookingService');
function bookingRoutes(db){const router=express.Router();const service=createBookingService(db);router.use(authenticate);router.get('/me',(req,res,next)=>{try{res.json({bookings:service.mine(req.user.id)});}catch(e){next(e);}});router.post('/:id/cancel',(req,res,next)=>{try{res.json({booking:service.cancel(req.user.id,Number(req.params.id))});}catch(e){next(e);}});return router;}
module.exports=bookingRoutes;
