package com.example.Code.Architect.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

/**
 * Sends transactional email. When SMTP is not configured (spring.mail.host empty)
 * the message is written to the log instead, so local development still works.
 */
@Service
public class MailService {

    private static final Logger log = LoggerFactory.getLogger(MailService.class);

    private final ObjectProvider<JavaMailSender> mailSender;
    private final String from;
    private final boolean smtpConfigured;

    public MailService(
            ObjectProvider<JavaMailSender> mailSender,
            @Value("${codearchitect.mail.from:no-reply@codearchitect.local}") String from,
            // An empty spring.mail.host still creates a JavaMailSender bean, so check it explicitly.
            @Value("${spring.mail.host:}") String host) {
        this.mailSender = mailSender;
        this.from = from;
        this.smtpConfigured = host != null && !host.isBlank();
    }

    public void send(String to, String subject, String body) {
        JavaMailSender sender = smtpConfigured ? mailSender.getIfAvailable() : null;

        if (sender == null) {
            log.warn("SMTP not configured (set MAIL_HOST). Email to {} not sent.\nSubject: {}\n{}", to, subject, body);
            return;
        }

        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(to);
        message.setSubject(subject);
        message.setText(body);

        try {
            sender.send(message);
        } catch (Exception ex) {
            log.error("Failed to send email to {}: {}", to, ex.getMessage());
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE,
                    "We could not send the email right now. Please try again in a few minutes.");
        }
    }
}
