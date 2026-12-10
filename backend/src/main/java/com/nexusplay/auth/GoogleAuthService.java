package com.nexusplay.auth;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexusplay.common.ApiException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;

@Service
public class GoogleAuthService {

    private static final String TOKEN_INFO_URL = "https://oauth2.googleapis.com/tokeninfo?id_token=";

    public record GoogleUserInfo(String sub, String email, String name, boolean emailVerified) {}

    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;
    private final String clientId;

    public GoogleAuthService(
            ObjectMapper objectMapper,
            @Value("${app.auth.google-client-id:}") String clientId) {
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .build();
        this.clientId = clientId != null ? clientId.trim() : "";
    }

    public boolean isConfigured() {
        return !clientId.isEmpty();
    }

    public String getClientId() {
        return clientId;
    }

    public GoogleUserInfo verifyIdToken(String idToken) {
        if (!isConfigured()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Google Sign-In is not configured on this server (set GOOGLE_CLIENT_ID).");
        }
        if (idToken == null || idToken.isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Missing Google credential token");
        }

        try {
            String url = TOKEN_INFO_URL + URLEncoder.encode(idToken.trim(), StandardCharsets.UTF_8);
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofSeconds(10))
                    .GET()
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) {
                throw new ApiException(HttpStatus.UNAUTHORIZED, "Invalid or expired Google credential");
            }

            JsonNode root = objectMapper.readTree(response.body());
            String aud = root.path("aud").asText("");
            String iss = root.path("iss").asText("");
            String sub = root.path("sub").asText("");
            String email = root.path("email").asText("").trim().toLowerCase();
            String name = root.path("name").asText("").trim();
            boolean verified = "true".equalsIgnoreCase(root.path("email_verified").asText("false"));

            if (!clientId.equals(aud)) {
                throw new ApiException(HttpStatus.UNAUTHORIZED, "Google token audience mismatch");
            }
            if (!"accounts.google.com".equals(iss) && !"https://accounts.google.com".equals(iss)) {
                throw new ApiException(HttpStatus.UNAUTHORIZED, "Invalid Google token issuer");
            }
            if (sub.isEmpty() || email.isEmpty() || !verified) {
                throw new ApiException(HttpStatus.UNAUTHORIZED, "Google account email is not verified");
            }

            return new GoogleUserInfo(sub, email, name, true);
        } catch (ApiException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new ApiException(HttpStatus.BAD_GATEWAY,
                    "Could not verify Google login: " + ex.getMessage());
        }
    }
}
