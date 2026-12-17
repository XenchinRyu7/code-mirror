import {
  checkPin,
  getDefaultOwner,
  getDefaultRepo,
  jsonResponse,
  type Env,
} from './_github';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const pinRequired = Boolean((env.ACCESS_PIN || '').trim());
  const authenticated = checkPin(request, env);

  if (pinRequired && !authenticated) {
    return jsonResponse({
      defaultOwner: '',
      defaultRepo: '',
      hasToken: false,
      pinRequired: true,
      authenticated: false,
    });
  }

  return jsonResponse({
    defaultOwner: getDefaultOwner(env),
    defaultRepo: getDefaultRepo(env),
    hasToken: Boolean((env.GITHUB_TOKEN || '').trim()),
    pinRequired,
    authenticated,
  });
};
