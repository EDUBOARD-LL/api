import type { Request, Response, NextFunction } from 'express'
import jwt from 'jsonwebtoken'
import { prisma } from './prisma.js'
export type AuthRequest = Request & { user?: {id:string;role:'STUDENT'|'ADMIN'} }
export async function authenticate(req:AuthRequest,res:Response,next:NextFunction){
 try{
  const header=req.headers.authorization
  if(!header?.startsWith('Bearer ')) return res.status(401).json({message:'Authentification requise.'})
  const decoded=jwt.verify(header.slice(7),process.env.JWT_SECRET||'dev-secret') as {id:string;role:'STUDENT'|'ADMIN'}
  const user=await prisma.user.findUnique({where:{id:decoded.id},select:{id:true,role:true,isActive:true}})
  if(!user||!user.isActive) return res.status(401).json({message:'Session invalide.'})
  req.user={id:user.id,role:user.role};next()
 }catch{return res.status(401).json({message:'Jeton invalide ou expiré.'})}
}
export function adminOnly(req:AuthRequest,res:Response,next:NextFunction){if(req.user?.role!=='ADMIN')return res.status(403).json({message:'Accès réservé à l’administration.'});next()}
