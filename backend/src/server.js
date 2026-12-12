require('dotenv').config();
const {createDatabase}=require('./config/database');
const {createApp}=require('./app');
const db=createDatabase();
const port=Number(process.env.PORT)||4000;
const server=createApp(db).listen(port,()=>console.log(`API listening on http://localhost:${port}`));
function shutdown(){server.close(()=>{db.close();process.exit(0);});}
process.on('SIGINT',shutdown);process.on('SIGTERM',shutdown);
