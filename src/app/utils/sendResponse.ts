import type { Response } from 'express';

export interface ResponseMeta {
  page: number;
  limit: number;
  total: number;
  totalPage: number;
}

export interface ApiResponse<T> {
  statusCode: number;
  success: boolean;
  message: string;
  meta?: ResponseMeta;
  data?: T;
}

const sendResponse = <T>(res: Response, payload: ApiResponse<T>): void => {
  const responseBody: {
    success: boolean;
    statusCode: number;
    message: string;
    meta?: ResponseMeta;
    data?: T;
  } = {
    success: payload.success,
    statusCode: payload.statusCode,
    message: payload.message,
  };

  if (payload.meta !== undefined) {
    responseBody.meta = payload.meta;
  }

  if (payload.data !== undefined) {
    responseBody.data = payload.data;
  }

  res.status(payload.statusCode).json(responseBody);
};

export default sendResponse;
