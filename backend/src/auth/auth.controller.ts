
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';

import { Public, SkipCsrf } from '../common/decorators/auth.decorator';
import {
  AuthContextUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator';

import {
  CSRF_COOKIE_NAME,
  SESSION_COOKIE_NAME,
} from '../common/guards/session-auth.guard';

import { generateRandomToken } from '../common/utils/crypto.util';
import { AuthService, SessionIssueResult } from './auth.service';

import {
  AcceptInviteDto,
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  RegisterWorkspaceDto,
  ResetPasswordDto,
  UpdateProfileDto,
} from './dto/auth.dto';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly config: ConfigService,
  ) { }

  /**
   * Shared cookie configuration.
   * Production: SameSite=None; Secure
   * Development: SameSite=Lax
   */
  private getCookieOptions(httpOnly: boolean, maxAge?: number) {
    const secure =
      this.config.get<string>('COOKIE_SECURE') === 'true';

    return {
      httpOnly,
      sameSite: secure ? ('none' as const) : ('lax' as const),
      secure,
      path: '/',
      ...(maxAge !== undefined ? { maxAge } : {}),
    };
  }

  private setAuthCookies(
    res: Response,
    issued: SessionIssueResult,
  ): void {
    const maxAge = Math.max(
      issued.expiresAt.getTime() - Date.now(),
      60_000,
    );

    res.cookie(
      SESSION_COOKIE_NAME,
      issued.rawToken,
      this.getCookieOptions(true, maxAge),
    );

    res.cookie(
      CSRF_COOKIE_NAME,
      issued.csrfToken,
      this.getCookieOptions(false, maxAge),
    );
  }

  private clearAuthCookies(res: Response): void {
    res.clearCookie(
      SESSION_COOKIE_NAME,
      this.getCookieOptions(true),
    );

    res.clearCookie(
      CSRF_COOKIE_NAME,
      this.getCookieOptions(false),
    );
  }

  @Public()
  @Get('csrf')
  @ApiOperation({ summary: 'Issue or retrieve CSRF token cookie' })
  getCsrf(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const existing = req.cookies?.[
      CSRF_COOKIE_NAME
    ] as string | undefined;

    const csrfToken = existing || generateRandomToken(24);

    if (!existing) {
      res.cookie(
        CSRF_COOKIE_NAME,
        csrfToken,
        this.getCookieOptions(false),
      );
    }

    return { csrfToken };
  }

  @Public()
  @SkipCsrf()
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sign in with email and password' })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const issued = await this.authService.login(dto, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });

    this.setAuthCookies(res, issued);

    return {
      user: issued.user,
      token: issued.rawToken,
      csrfToken: issued.csrfToken,
    };
  }

  @Public()
  @SkipCsrf()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('register')
  @ApiOperation({
    summary: 'Register a new workspace and admin account',
  })
  async register(
    @Body() dto: RegisterWorkspaceDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const issued = await this.authService.registerWorkspace(dto, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });

    this.setAuthCookies(res, issued);

    return {
      user: issued.user,
      token: issued.rawToken,
      csrfToken: issued.csrfToken,
    };
  }

  @Public()
  @Get('invite/:token')
  @ApiOperation({
    summary: 'Preview workspace invitation details',
  })
  async previewInvite(@Param('token') token: string) {
    return this.authService.getInvitePreview(token);
  }

  @Public()
  @SkipCsrf()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('accept-invite')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Accept workspace invitation and create account',
  })
  async acceptInvite(
    @Body() dto: AcceptInviteDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const issued = await this.authService.acceptInvite(dto, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });

    this.setAuthCookies(res, issued);

    return {
      user: issued.user,
      token: issued.rawToken,
      csrfToken: issued.csrfToken,
    };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Sign out and revoke current session' })
  async logout(
    @CurrentUser() user: AuthContextUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.authService.logout(user.sessionId);

    this.clearAuthCookies(res);

    return { message: 'Signed out successfully.' };
  }

  @Public()
  @SkipCsrf()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request password reset token' })
  async forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto);
  }

  @Public()
  @SkipCsrf()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Reset password using issued reset token',
  })
  async resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get authenticated user and workspace context',
  })
  async me(@CurrentUser() user: AuthContextUser) {
    return { user };
  }

  @Patch('profile')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update current user profile' })
  async updateProfile(
    @CurrentUser() user: AuthContextUser,
    @Body() dto: UpdateProfileDto,
  ) {
    const updated = await this.authService.updateProfile(user, dto);

    return { user: updated };
  }

  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Change current user password' })
  async changePassword(
    @CurrentUser() user: AuthContextUser,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.authService.changePassword(user, dto);
  }
}
