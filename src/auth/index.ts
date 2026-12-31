export {
  AuthorizationError,
  getActorContext,
  getServerActorContext,
  requireActorRole,
  requireAuthenticatedActor,
  type GetActorContextOptions,
} from "./actor-context";
export {
  AUTH_COOKIE_PREFIX,
  AUTH_SECURE_SESSION_COOKIE_NAME,
  AUTH_SESSION_COOKIE_BASE_NAME,
  AuthConfigurationError,
  AuthDatabaseUnavailableError,
  createClinbaseAuth,
  createFailClosedStatelessAuth,
  getExpectedSessionCookieNames,
  resolveAuthBaseUrl,
  resolveAuthSecret,
  runWithAuthInstance,
  tryResolveAuthConnectionString,
  tryResolveCloudflareAuthEnv,
  type ClinbaseAuth,
  type ClinbaseAuthRuntimeEnv,
  type CreateClinbaseAuthOptions,
  type RunWithAuthInstanceOptions,
} from "./config";
export {
  AuthEmailTransportNotConfiguredError,
  createDefaultAuthEmailTransport,
  type AuthEmailTransport,
  type LocalEmailDeliverySink,
  type PasswordResetEmailPayload,
  type VerificationEmailPayload,
} from "./email-transport";
export {
  mapAuthErrorToMessage,
  type AuthClientErrorLike,
} from "./error-messages";
export {
  buildSignInRedirectHref,
  sanitizeReturnPath,
} from "./navigation";
export {
  requirePrivatePageAccess,
  type PrivatePageAccessResult,
} from "./page-guard";
export {
  forgotPasswordInputSchema,
  PROFESSIONAL_CATEGORIES,
  resetPasswordInputSchema,
  signInInputSchema,
  signUpInputSchema,
  THEME_PREFERENCES,
  updateOwnProfileInputSchema,
  type ForgotPasswordInput,
  type ResetPasswordInput,
  type SignInInput,
  type SignUpInput,
  type UpdateOwnProfileInput,
} from "./schemas";
