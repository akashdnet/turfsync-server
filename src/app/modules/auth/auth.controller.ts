import AppError from '../../utils/AppError';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { AuthService, type LoginPayload, type SignupPayload } from './auth.service';

const signup = catchAsync(async (req, res) => {
  const result = await AuthService.signup(req.body as SignupPayload);

  sendResponse(res, {
    statusCode: 201,
    success: true,
    message: 'Account created successfully',
    data: result,
  });
});

const login = catchAsync(async (req, res) => {
  const result = await AuthService.login(req.body as LoginPayload);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Login successful',
    data: result,
  });
});

const googleLogin = catchAsync(async (req, res) => {
  const { idToken } = req.body as { idToken: string };
  const result = await AuthService.googleLogin(idToken);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Google login successful',
    data: result,
  });
});

const getMe = catchAsync(async (req, res) => {
  if (!req.user) {
    throw new AppError(401, 'You are not authorized. Please login.');
  }

  const user = await AuthService.getMe(req.user.id);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'User profile retrieved successfully',
    data: user,
  });
});

export const AuthController = {
  signup,
  login,
  googleLogin,
  getMe,
};
