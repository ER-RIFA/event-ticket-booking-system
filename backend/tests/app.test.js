const request=require('supertest');
const {createDatabase}=require('../src/config/database');
const {createApp}=require('../src/app');
let db,app,adminToken,userToken,eventId;
const future=()=>new Date(Date.now()+86400000).toISOString();
async function registerAndLogin(role='USER',email='user@example.com'){
  const r=await request(app).post('/api/auth/register').send({name:'Test User',email,password:'password123'});expect(r.status).toBe(201);
  if(role==='ADMIN')db.prepare("UPDATE users SET role='ADMIN' WHERE email=?").run(email);
  const l=await request(app).post('/api/auth/login').send({email,password:'password123'});expect(l.status).toBe(200);return l.body.token;
}
beforeEach(async()=>{db=createDatabase(':memory:');app=createApp(db);userToken=await registerAndLogin();adminToken=await registerAndLogin('ADMIN','admin@example.com');const e=await request(app).post('/api/events').set('Authorization',`Bearer ${adminToken}`).send({eventCode:'ROCK-01',name:'Rock Festival',venue:'Arena',category:'concert',startsAt:future(),ticketPrice:500,seatsAvailable:5});expect(e.status).toBe(201);eventId=e.body.event.id;});
afterEach(()=>db.close());
describe('authentication',()=>{
 it('rejects duplicate email registrations',async()=>{const r=await request(app).post('/api/auth/register').send({name:'Other User',email:'user@example.com',password:'password123'});expect(r.status).toBe(409);});
 it('rejects invalid credentials',async()=>{const r=await request(app).post('/api/auth/login').send({email:'user@example.com',password:'wrongpass'});expect(r.status).toBe(401);});
 it('protects admin routes',async()=>{const r=await request(app).post('/api/events').set('Authorization',`Bearer ${userToken}`).send({});expect(r.status).toBe(403);});
});
describe('events',()=>{
 it('lists upcoming events',async()=>{const r=await request(app).get('/api/events');expect(r.status).toBe(200);expect(r.body.events).toHaveLength(1);});
 it('rejects duplicate event codes',async()=>{const r=await request(app).post('/api/events').set('Authorization',`Bearer ${adminToken}`).send({eventCode:'rock-01',name:'Duplicate',venue:'Arena',category:'concert',startsAt:future(),ticketPrice:10,seatsAvailable:2});expect(r.status).toBe(409);});
 it('searches events by name',async()=>{const r=await request(app).get('/api/events/search?q=Rock');expect(r.body.events).toHaveLength(1);});
});
describe('bookings',()=>{
 it('books tickets, calculates total and decrements inventory',async()=>{const r=await request(app).post(`/api/events/${eventId}/book`).set('Authorization',`Bearer ${userToken}`).send({tickets:2});expect(r.status).toBe(201);expect(r.body.booking.total_price).toBe(1000);expect(db.prepare('SELECT seats_available FROM events WHERE id=?').get(eventId).seats_available).toBe(3);});
 it('rejects invalid ticket counts without changing seats',async()=>{const r=await request(app).post(`/api/events/${eventId}/book`).set('Authorization',`Bearer ${userToken}`).send({tickets:0});expect(r.status).toBe(400);expect(db.prepare('SELECT seats_available FROM events WHERE id=?').get(eventId).seats_available).toBe(5);});
 it('rejects overbooking without changing seats',async()=>{const r=await request(app).post(`/api/events/${eventId}/book`).set('Authorization',`Bearer ${userToken}`).send({tickets:6});expect(r.status).toBe(409);expect(db.prepare('SELECT seats_available FROM events WHERE id=?').get(eventId).seats_available).toBe(5);});
 it('allows the owner to cancel once and restores seats',async()=>{const b=await request(app).post(`/api/events/${eventId}/book`).set('Authorization',`Bearer ${userToken}`).send({tickets:2});const c=await request(app).post(`/api/bookings/${b.body.booking.id}/cancel`).set('Authorization',`Bearer ${userToken}`);expect(c.status).toBe(200);expect(c.body.booking.status).toBe('CANCELLED');expect(db.prepare('SELECT seats_available FROM events WHERE id=?').get(eventId).seats_available).toBe(5);});
 it('does not allow another user to cancel a booking',async()=>{const b=await request(app).post(`/api/events/${eventId}/book`).set('Authorization',`Bearer ${userToken}`).send({tickets:1});const other=await registerAndLogin('USER','other@example.com');const c=await request(app).post(`/api/bookings/${b.body.booking.id}/cancel`).set('Authorization',`Bearer ${other}`);expect(c.status).toBe(403);});
 it('does not allow a booking to be cancelled twice',async()=>{const b=await request(app).post(`/api/events/${eventId}/book`).set('Authorization',`Bearer ${userToken}`).send({tickets:1});await request(app).post(`/api/bookings/${b.body.booking.id}/cancel`).set('Authorization',`Bearer ${userToken}`);const c=await request(app).post(`/api/bookings/${b.body.booking.id}/cancel`).set('Authorization',`Bearer ${userToken}`);expect(c.status).toBe(409);});
});
