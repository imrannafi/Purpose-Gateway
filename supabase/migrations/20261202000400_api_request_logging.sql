-- API request log + daily usage counters, written atomically by the "api"
-- Edge Function. Executable only by service_role.
CREATE OR REPLACE FUNCTION public.gw_log_api_request(
  p_request_id text, p_merchant uuid, p_api_key uuid, p_env public.environment,
  p_method public.http_method, p_path text, p_status integer, p_latency integer,
  p_ip inet, p_user_agent text, p_error_code text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  INSERT INTO public.api_request_logs (request_id, merchant_id, api_key_id, environment, method, path,
                                       status_code, latency_ms, ip_address, user_agent, error_code)
  VALUES (p_request_id, p_merchant, p_api_key, p_env, p_method, left(p_path, 255),
          p_status, p_latency, p_ip, left(p_user_agent, 500), p_error_code);

  INSERT INTO public.api_usage_daily AS u (merchant_id, environment, usage_date, total_requests, successful_requests,
                                           client_errors, server_errors, total_latency_ms, updated_at)
  VALUES (p_merchant, p_env, (now() AT TIME ZONE 'Asia/Dhaka')::date, 1,
          (p_status < 400)::int, (p_status BETWEEN 400 AND 499)::int, (p_status >= 500)::int, p_latency, now())
  ON CONFLICT (merchant_id, environment, usage_date) DO UPDATE
     SET total_requests      = u.total_requests + 1,
         successful_requests = u.successful_requests + EXCLUDED.successful_requests,
         client_errors       = u.client_errors + EXCLUDED.client_errors,
         server_errors       = u.server_errors + EXCLUDED.server_errors,
         total_latency_ms    = u.total_latency_ms + EXCLUDED.total_latency_ms,
         updated_at          = now();
END $function$;

REVOKE EXECUTE ON FUNCTION public.gw_log_api_request(text, uuid, uuid, public.environment, public.http_method, text, integer, integer, inet, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gw_log_api_request(text, uuid, uuid, public.environment, public.http_method, text, integer, integer, inet, text, text)
  TO service_role;
